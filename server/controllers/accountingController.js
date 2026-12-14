const mongoose = require('mongoose');
const Account = require('../models/Account');
const JournalVoucher = require('../models/JournalVoucher');
const LedgerEntry = require('../models/LedgerEntry');

const tenantIdFor = req => req.user.tenantId || req.user._id;

const defaultAccounts = [
  { code: '1001', name: 'Cash', type: 'asset', subType: 'cash' },
  { code: '1002', name: 'Bank Accounts', type: 'asset', subType: 'bank' },
  { code: '1101', name: 'Accounts Receivable', type: 'asset', subType: 'receivable' },
  { code: '1201', name: 'Inventory', type: 'asset', subType: 'inventory' },
  { code: '2001', name: 'Accounts Payable', type: 'liability', subType: 'payable' },
  { code: '2002', name: 'GST Payable', type: 'liability', subType: 'tax' },
  { code: '3001', name: 'Owner Capital', type: 'equity', subType: 'capital' },
  { code: '4001', name: 'Sales Revenue', type: 'income', subType: 'sales' },
  { code: '4002', name: 'Sales Return', type: 'income', subType: 'return' },
  { code: '5001', name: 'Cost of Goods Sold', type: 'expense', subType: 'cogs' },
  { code: '5002', name: 'Purchase Expense', type: 'expense', subType: 'purchase' },
  { code: '5003', name: 'Purchase Return', type: 'expense', subType: 'return' },
  { code: '5004', name: 'Operating Expenses', type: 'expense', subType: 'operating' }
];

const ensureDefaultAccounts = async tenantId => {
  for (const account of defaultAccounts) {
    await Account.findOneAndUpdate(
      { tenantId, code: account.code },
      { $setOnInsert: { ...account, tenantId, status: 'active', allowManualEntry: true } },
      { upsert: true, setDefaultsOnInsert: true }
    );
  }
};

exports.getAccounts = async (req, res) => {
  try {
    const tenantId = tenantIdFor(req);
    await ensureDefaultAccounts(tenantId);
    const { search, type, status, page = 1, limit = 100 } = req.query;
    const query = { tenantId };
    if (search) query.$or = [{ code: { $regex: search, $options: 'i' } }, { name: { $regex: search, $options: 'i' } }];
    if (type) query.type = type;
    if (status) query.status = status;
    const currentPage = Math.max(parseInt(page, 10) || 1, 1);
    const pageSize = Math.min(Math.max(parseInt(limit, 10) || 100, 1), 500);
    const [accounts, total] = await Promise.all([
      Account.find(query).sort({ code: 1 }).skip((currentPage - 1) * pageSize).limit(pageSize),
      Account.countDocuments(query)
    ]);
    res.status(200).json({ success: true, data: accounts, pagination: { total, page: currentPage, pages: Math.ceil(total / pageSize) } });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.createAccount = async (req, res) => {
  try {
    const tenantId = tenantIdFor(req);
    const account = await Account.create({ ...req.body, tenantId });
    res.status(201).json({ success: true, data: account });
  } catch (error) {
    if (error.code === 11000) return res.status(400).json({ success: false, message: 'Account code already exists' });
    res.status(400).json({ success: false, message: error.message });
  }
};

exports.updateAccount = async (req, res) => {
  try {
    const tenantId = tenantIdFor(req);
    const account = await Account.findOneAndUpdate(
      { _id: req.params.id, tenantId },
      req.body,
      { new: true, runValidators: true }
    );
    if (!account) return res.status(404).json({ success: false, message: 'Account not found' });
    res.status(200).json({ success: true, data: account });
  } catch (error) {
    if (error.code === 11000) return res.status(400).json({ success: false, message: 'Account code already exists' });
    res.status(400).json({ success: false, message: error.message });
  }
};

exports.getVouchers = async (req, res) => {
  try {
    const tenantId = tenantIdFor(req);
    const { status, type, search, page = 1, limit = 20 } = req.query;
    const query = { tenantId };
    if (status) query.status = status;
    if (type) query.voucherType = type;
    if (search) query.$or = [{ voucherNumber: { $regex: search, $options: 'i' } }, { referenceNumber: { $regex: search, $options: 'i' } }, { narration: { $regex: search, $options: 'i' } }];
    const currentPage = Math.max(parseInt(page, 10) || 1, 1);
    const pageSize = Math.min(Math.max(parseInt(limit, 10) || 20, 1), 100);
    const [vouchers, total] = await Promise.all([
      JournalVoucher.find(query).populate('lines.account', 'code name type').sort({ voucherDate: -1, createdAt: -1 }).skip((currentPage - 1) * pageSize).limit(pageSize),
      JournalVoucher.countDocuments(query)
    ]);
    res.status(200).json({ success: true, data: vouchers, pagination: { total, page: currentPage, pages: Math.ceil(total / pageSize) } });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.createVoucher = async (req, res) => {
  try {
    const tenantId = tenantIdFor(req);
    const { voucherDate, voucherType, referenceNumber, narration, lines, status } = req.body;
    if (!Array.isArray(lines) || lines.length < 2) throw new Error('A voucher requires at least two lines');

    let debitTotal = 0;
    let creditTotal = 0;
    const normalizedLines = [];
    for (const line of lines) {
      const debit = Number(line.debit) || 0;
      const credit = Number(line.credit) || 0;
      if (debit < 0 || credit < 0) throw new Error('Debit and credit amounts cannot be negative');
      if ((debit > 0 && credit > 0) || (debit === 0 && credit === 0)) throw new Error('Each line must contain debit or credit, but not both');
      const account = await Account.findOne({ _id: line.account, tenantId, status: 'active' });
      if (!account) throw new Error('One or more accounts are invalid or inactive');
      debitTotal += debit;
      creditTotal += credit;
      normalizedLines.push({
        account: line.account,
        debit,
        credit,
        description: line.description,
        partyType: line.partyType,
        partyId: line.partyId
      });
    }
    if (Math.abs(debitTotal - creditTotal) > 0.001) throw new Error(`Voucher is not balanced: debit ₹${debitTotal}, credit ₹${creditTotal}`);

    const count = await JournalVoucher.countDocuments({ tenantId });
    const voucherNumber = `JV-${new Date().getFullYear()}-${String(count + 1).padStart(5, '0')}`;
    const voucher = await JournalVoucher.create({
      tenantId,
      voucherNumber,
      voucherDate: voucherDate || new Date(),
      voucherType: voucherType || 'journal',
      referenceNumber,
      narration,
      lines: normalizedLines,
      status: status === 'posted' ? 'posted' : 'draft',
      createdBy: req.user._id,
      postedBy: status === 'posted' ? req.user._id : undefined,
      postedAt: status === 'posted' ? new Date() : undefined
    });

    if (voucher.status === 'posted') {
      await LedgerEntry.insertMany(normalizedLines.map(line => ({
        tenantId,
        account: line.account,
        voucher: voucher._id,
        voucherNumber,
        voucherDate: voucher.voucherDate,
        voucherType: voucher.voucherType,
        debit: line.debit,
        credit: line.credit,
        description: line.description,
        partyType: line.partyType,
        partyId: line.partyId
      })));
    }
    res.status(201).json({ success: true, data: voucher });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

exports.postVoucher = async (req, res) => {
  const session = await mongoose.startSession();
  session.startTransaction();
  try {
    const tenantId = tenantIdFor(req);
    const voucher = await JournalVoucher.findOne({ _id: req.params.id, tenantId }).session(session);
    if (!voucher) throw new Error('Voucher not found');
    if (voucher.status === 'posted') throw new Error('Voucher is already posted');
    if (voucher.status === 'cancelled') throw new Error('Cancelled voucher cannot be posted');

    let debitTotal = 0;
    let creditTotal = 0;
    for (const line of voucher.lines) {
      debitTotal += line.debit;
      creditTotal += line.credit;
    }
    if (Math.abs(debitTotal - creditTotal) > 0.001) throw new Error('Voucher is not balanced');

    voucher.status = 'posted';
    voucher.postedBy = req.user._id;
    voucher.postedAt = new Date();
    await voucher.save({ session });
    await LedgerEntry.insertMany(voucher.lines.map(line => ({
      tenantId,
      account: line.account,
      voucher: voucher._id,
      voucherNumber: voucher.voucherNumber,
      voucherDate: voucher.voucherDate,
      voucherType: voucher.voucherType,
      debit: line.debit,
      credit: line.credit,
      description: line.description,
      partyType: line.partyType,
      partyId: line.partyId
    })), { session });

    await session.commitTransaction();
    session.endSession();
    res.status(200).json({ success: true, data: voucher });
  } catch (error) {
    await session.abortTransaction();
    session.endSession();
    res.status(400).json({ success: false, message: error.message });
  }
};

exports.cancelVoucher = async (req, res) => {
  const session = await mongoose.startSession();
  session.startTransaction();
  try {
    const tenantId = tenantIdFor(req);
    const voucher = await JournalVoucher.findOne({ _id: req.params.id, tenantId }).session(session);
    if (!voucher) throw new Error('Voucher not found');
    if (voucher.status === 'cancelled') throw new Error('Voucher is already cancelled');

    if (voucher.status === 'posted') {
      await LedgerEntry.deleteMany({ tenantId, voucher: voucher._id }).session(session);
    }
    voucher.status = 'cancelled';
    voucher.cancelledBy = req.user._id;
    voucher.cancelledAt = new Date();
    await voucher.save({ session });

    await session.commitTransaction();
    session.endSession();
    res.status(200).json({ success: true, data: voucher });
  } catch (error) {
    await session.abortTransaction();
    session.endSession();
    res.status(400).json({ success: false, message: error.message });
  }
};

exports.getLedger = async (req, res) => {
  try {
    const tenantId = tenantIdFor(req);
    const { accountId, startDate, endDate, page = 1, limit = 100 } = req.query;
    const query = { tenantId };
    if (accountId) query.account = accountId;
    if (startDate || endDate) {
      query.voucherDate = {};
      if (startDate) query.voucherDate.$gte = new Date(`${startDate}T00:00:00.000Z`);
      if (endDate) query.voucherDate.$lte = new Date(`${endDate}T23:59:59.999Z`);
    }

    const currentPage = Math.max(parseInt(page, 10) || 1, 1);
    const pageSize = Math.min(Math.max(parseInt(limit, 10) || 100, 1), 500);
    const [entries, total] = await Promise.all([
      LedgerEntry.find(query)
        .populate('account', 'code name type')
        .populate('voucher', 'voucherNumber voucherType status')
        .sort({ voucherDate: 1, createdAt: 1 })
        .skip((currentPage - 1) * pageSize)
        .limit(pageSize),
      LedgerEntry.countDocuments(query)
    ]);

    const runningRows = [];
    let runningBalance = 0;
    entries.forEach(entry => {
      runningBalance += Number(entry.debit || 0) - Number(entry.credit || 0);
      runningRows.push({
        ...entry.toObject(),
        runningBalance
      });
    });

    res.status(200).json({
      success: true,
      data: runningRows,
      pagination: { total, page: currentPage, pages: Math.ceil(total / pageSize) }
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.getTrialBalance = async (req, res) => {
  try {
    const tenantId = tenantIdFor(req);
    const tenantObjId = new mongoose.Types.ObjectId(tenantId);
    const { endDate } = req.query;
    const ledgerMatch = { tenantId: tenantObjId };
    if (endDate) ledgerMatch.voucherDate = { $lte: new Date(`${endDate}T23:59:59.999Z`) };

    await ensureDefaultAccounts(tenantId);
    const accounts = await Account.find({ tenantId: tenantObjId, status: 'active' }).sort({ code: 1 });
    const ledgerTotals = await LedgerEntry.aggregate([
      { $match: ledgerMatch },
      {
        $group: {
          _id: '$account',
          debit: { $sum: '$debit' },
          credit: { $sum: '$credit' }
        }
      }
    ]);
    const totalsByAccount = new Map(ledgerTotals.map(row => [row._id.toString(), row]));

    let totalDebit = 0;
    let totalCredit = 0;
    const rows = accounts.map(account => {
      const ledger = totalsByAccount.get(account._id.toString());
      const opening = Number(account.openingBalance || 0);
      let debit = Number(ledger?.debit || 0);
      let credit = Number(ledger?.credit || 0);

      if (account.openingBalanceType === 'debit') debit += opening;
      else credit += opening;

      const closing = debit - credit;
      const debitClosing = closing >= 0 ? closing : 0;
      const creditClosing = closing < 0 ? -closing : 0;
      totalDebit += debitClosing;
      totalCredit += creditClosing;

      return {
        accountId: account._id,
        code: account.code,
        name: account.name,
        type: account.type,
        debit: debitClosing,
        credit: creditClosing
      };
    });

    res.status(200).json({
      success: true,
      data: {
        rows,
        totalDebit,
        totalCredit,
        balanced: Math.abs(totalDebit - totalCredit) < 0.001
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.getProfitAndLoss = async (req, res) => {
  try {
    const tenantId = tenantIdFor(req);
    const tenantObjId = new mongoose.Types.ObjectId(tenantId);
    const { startDate, endDate } = req.query;
    const match = { tenantId: tenantObjId };
    if (startDate || endDate) {
      match.voucherDate = {};
      if (startDate) match.voucherDate.$gte = new Date(`${startDate}T00:00:00.000Z`);
      if (endDate) match.voucherDate.$lte = new Date(`${endDate}T23:59:59.999Z`);
    }

    await ensureDefaultAccounts(tenantId);
    const totals = await LedgerEntry.aggregate([
      { $match: match },
      {
        $lookup: {
          from: 'accounts',
          localField: 'account',
          foreignField: '_id',
          as: 'accountInfo'
        }
      },
      { $unwind: '$accountInfo' },
      {
        $match: {
          'accountInfo.tenantId': tenantObjId,
          'accountInfo.type': { $in: ['income', 'expense'] }
        }
      },
      {
        $group: {
          _id: '$account',
          code: { $first: '$accountInfo.code' },
          name: { $first: '$accountInfo.name' },
          type: { $first: '$accountInfo.type' },
          debit: { $sum: '$debit' },
          credit: { $sum: '$credit' }
        }
      },
      { $sort: { code: 1 } }
    ]);

    const income = [];
    const expenses = [];
    let totalIncome = 0;
    let totalExpenses = 0;
    totals.forEach(row => {
      if (row.type === 'income') {
        const amount = Number(row.credit || 0) - Number(row.debit || 0);
        income.push({ code: row.code, name: row.name, amount });
        totalIncome += amount;
      } else {
        const amount = Number(row.debit || 0) - Number(row.credit || 0);
        expenses.push({ code: row.code, name: row.name, amount });
        totalExpenses += amount;
      }
    });

    res.status(200).json({
      success: true,
      data: {
        income,
        expenses,
        totalIncome,
        totalExpenses,
        netProfit: totalIncome - totalExpenses
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.getBalanceSheet = async (req, res) => {
  try {
    const tenantId = tenantIdFor(req);
    const tenantObjId = new mongoose.Types.ObjectId(tenantId);
    const { endDate } = req.query;
    const match = { tenantId: tenantObjId };
    if (endDate) match.voucherDate = { $lte: new Date(`${endDate}T23:59:59.999Z`) };

    await ensureDefaultAccounts(tenantId);
    const accounts = await Account.find({
      tenantId: tenantObjId,
      status: 'active',
      type: { $in: ['asset', 'liability', 'equity'] }
    }).sort({ code: 1 });
    const ledgerTotals = await LedgerEntry.aggregate([
      { $match: match },
      { $group: { _id: '$account', debit: { $sum: '$debit' }, credit: { $sum: '$credit' } } }
    ]);
    const totalsByAccount = new Map(ledgerTotals.map(row => [row._id.toString(), row]));

    const assets = [];
    const liabilities = [];
    const equity = [];
    let totalAssets = 0;
    let totalLiabilities = 0;
    let totalEquity = 0;

    accounts.forEach(account => {
      const ledger = totalsByAccount.get(account._id.toString());
      const opening = Number(account.openingBalance || 0);
      let debit = Number(ledger?.debit || 0);
      let credit = Number(ledger?.credit || 0);
      if (account.openingBalanceType === 'debit') debit += opening;
      else credit += opening;
      const balance = debit - credit;
      const item = { code: account.code, name: account.name, amount: balance };

      if (account.type === 'asset') {
        assets.push(item);
        totalAssets += balance;
      } else if (account.type === 'liability') {
        item.amount = -balance;
        liabilities.push(item);
        totalLiabilities += item.amount;
      } else {
        item.amount = -balance;
        equity.push(item);
        totalEquity += item.amount;
      }
    });

    res.status(200).json({
      success: true,
      data: {
        assets,
        liabilities,
        equity,
        totalAssets,
        totalLiabilities,
        totalEquity,
        balanced: Math.abs(totalAssets - (totalLiabilities + totalEquity)) < 0.001
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};
