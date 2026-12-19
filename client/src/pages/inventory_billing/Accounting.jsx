import React, { useEffect, useMemo, useState } from 'react';
import axios from '../../context/axios';
import { toast } from 'react-toastify';

const emptyLine = { account: '', debit: 0, credit: 0, description: '' };

const Accounting = () => {
  const [accounts, setAccounts] = useState([]);
  const [vouchers, setVouchers] = useState([]);
  const [ledger, setLedger] = useState([]);
  const [trialBalance, setTrialBalance] = useState({ rows: [], totalDebit: 0, totalCredit: 0, balanced: true });
  const [profitLoss, setProfitLoss] = useState({ income: [], expenses: [], totalIncome: 0, totalExpenses: 0, netProfit: 0 });
  const [balanceSheet, setBalanceSheet] = useState({ assets: [], liabilities: [], equity: [], totalAssets: 0, totalLiabilities: 0, totalEquity: 0, balanced: true });
  const [activeTab, setActiveTab] = useState('accounts');
  const [loading, setLoading] = useState(false);
  const [accountModal, setAccountModal] = useState(false);
  const [voucherModal, setVoucherModal] = useState(false);
  const [confirmAction, setConfirmAction] = useState(null); // { mode: 'post' | 'cancel', voucher }
  const [confirming, setConfirming] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [accountTypeFilter, setAccountTypeFilter] = useState('');
  const [accountForm, setAccountForm] = useState({
    code: '', name: '', type: 'asset', subType: '', openingBalance: 0,
    openingBalanceType: 'debit', status: 'active', allowManualEntry: true, description: ''
  });
  const [voucherForm, setVoucherForm] = useState({
    voucherDate: new Date().toISOString().slice(0, 10),
    voucherType: 'journal',
    referenceNumber: '',
    narration: '',
    status: 'draft',
    lines: [{ ...emptyLine }, { ...emptyLine }]
  });

  const fetchData = async () => {
    setLoading(true);
    try {
      const [accountRes, voucherRes, ledgerRes, trialRes, profitRes, balanceRes] = await Promise.all([
        axios.get('/accounting/accounts?limit=500', { withCredentials: true }),
        axios.get('/accounting/vouchers?limit=100', { withCredentials: true }),
        axios.get('/accounting/ledger?limit=100', { withCredentials: true }),
        axios.get('/accounting/reports/trial-balance', { withCredentials: true }),
        axios.get('/accounting/reports/profit-loss', { withCredentials: true }),
        axios.get('/accounting/reports/balance-sheet', { withCredentials: true })
      ]);
      setAccounts(accountRes.data?.data || []);
      setVouchers(voucherRes.data?.data || []);
      setLedger(ledgerRes.data?.data || []);
      if (trialRes.data?.data) setTrialBalance(trialRes.data.data);
      if (profitRes.data?.data) setProfitLoss(profitRes.data.data);
      if (balanceRes.data?.data) setBalanceSheet(balanceRes.data.data);
    } catch (error) {
      toast.error('Failed to load accounting data');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const totals = useMemo(() => ({
    debit: voucherForm.lines.reduce((sum, line) => sum + (Number(line.debit) || 0), 0),
    credit: voucherForm.lines.reduce((sum, line) => sum + (Number(line.credit) || 0), 0)
  }), [voucherForm.lines]);

  const updateLine = (index, field, value) => {
    const lines = [...voucherForm.lines];
    if (field === 'debit') {
      lines[index] = { ...lines[index], debit: Number(value) || 0, credit: 0 };
    } else if (field === 'credit') {
      lines[index] = { ...lines[index], credit: Number(value) || 0, debit: 0 };
    } else {
      lines[index] = { ...lines[index], [field]: value };
    }
    setVoucherForm({ ...voucherForm, lines });
  };

  const createAccount = async event => {
    event.preventDefault();
    if (!accountForm.code.trim() || !accountForm.name.trim()) return toast.warning('Account code and name are required');
    try {
      await axios.post('/accounting/accounts', accountForm, { withCredentials: true });
      toast.success('Account created');
      setAccountModal(false);
      setAccountForm({ code: '', name: '', type: 'asset', subType: '', openingBalance: 0, openingBalanceType: 'debit', status: 'active', allowManualEntry: true, description: '' });
      fetchData();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Failed to create account');
    }
  };

  const createVoucher = async event => {
    event.preventDefault();
    if (Math.abs(totals.debit - totals.credit) > 0.001) return toast.warning('Debit and credit totals must be equal');
    try {
      await axios.post('/accounting/vouchers', voucherForm, { withCredentials: true });
      toast.success(voucherForm.status === 'posted' ? 'Voucher posted' : 'Voucher saved as draft');
      setVoucherModal(false);
      setVoucherForm({ voucherDate: new Date().toISOString().slice(0, 10), voucherType: 'journal', referenceNumber: '', narration: '', status: 'draft', lines: [{ ...emptyLine }, { ...emptyLine }] });
      fetchData();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Failed to create voucher');
    }
  };

  const executeConfirmAction = async () => {
    if (!confirmAction?.voucher) return;
    const { mode, voucher } = confirmAction;
    setConfirming(true);
    try {
      if (mode === 'post') {
        await axios.post(`/accounting/vouchers/${voucher._id}/post`, {}, { withCredentials: true });
        toast.success('Voucher posted to ledger');
      } else {
        await axios.post(`/accounting/vouchers/${voucher._id}/cancel`, {}, { withCredentials: true });
        toast.success(voucher.status === 'posted' ? 'Posted voucher reversed' : 'Voucher cancelled');
      }
      setConfirmAction(null);
      fetchData();
    } catch (error) {
      toast.error(error.response?.data?.message || `Failed to ${mode} voucher`);
    } finally {
      setConfirming(false);
    }
  };

  const typeClass = type => ({
    asset: 'bg-emerald-50 text-emerald-700',
    liability: 'bg-rose-50 text-rose-700',
    equity: 'bg-indigo-50 text-indigo-700',
    income: 'bg-blue-50 text-blue-700',
    expense: 'bg-amber-50 text-amber-700'
  }[type] || 'bg-slate-100 text-slate-600');

  const statusClass = status => ({
    draft: 'bg-slate-100 text-slate-600',
    posted: 'bg-emerald-50 text-emerald-700 border border-emerald-200',
    cancelled: 'bg-rose-50 text-rose-700 border border-rose-200'
  }[status] || 'bg-slate-100 text-slate-600');

  return (
    <div className="p-4 md:p-6 bg-slate-50 min-h-screen font-['Urbanist',sans-serif]">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-emerald-50 border border-emerald-100 rounded-xl flex items-center justify-center">
            <svg className="w-5 h-5 text-emerald-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 3h18v18H3V3zm4 4h10M7 11h10M7 15h5m3 0h2m-5 4h7" />
            </svg>
          </div>
          <div><h1 className="text-2xl font-bold tracking-tight text-slate-900">Accounting</h1><p className="text-slate-500 text-[13px] mt-1 font-medium">Chart of accounts and double-entry vouchers</p></div>
        </div>
        <div className="flex gap-2">
          {activeTab === 'accounts' && <button onClick={() => setAccountModal(true)} className="bg-white border border-slate-200 text-slate-700 px-4 py-2 rounded-lg font-semibold text-sm shadow-sm">+ Add Account</button>}
          {activeTab === 'vouchers' && <button onClick={() => setVoucherModal(true)} className="bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 rounded-lg font-semibold text-sm shadow-sm">+ New Voucher</button>}
        </div>
      </div>

      <div className="flex flex-wrap gap-2 mb-6 bg-white p-1.5 rounded-xl shadow-sm border border-slate-200 w-fit">
        {[['accounts', 'Chart of Accounts'], ['vouchers', 'Journal Vouchers'], ['ledger', 'Ledger'], ['trial', 'Trial Balance'], ['profit', 'Profit & Loss'], ['balance', 'Balance Sheet']].map(([tab, label]) => (
          <button key={tab} onClick={() => setActiveTab(tab)} className={`px-4 py-2 rounded-lg text-sm font-semibold ${activeTab === tab ? 'bg-emerald-600 text-white' : 'text-slate-600 hover:bg-slate-50'}`}>{label}</button>
        ))}
      </div>

      {loading ? (
        <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-sm text-slate-500">Loading accounting data...</div>
      ) : activeTab === 'accounts' ? (
        <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
          <div className="p-4 border-b border-slate-100 flex flex-wrap items-center gap-3">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search code or account name..."
              className="px-3 py-1.5 text-xs border border-slate-200 rounded-lg outline-none focus:border-emerald-500 w-56"
            />
            <select
              value={accountTypeFilter}
              onChange={(e) => setAccountTypeFilter(e.target.value)}
              className="px-3 py-1.5 text-xs border border-slate-200 rounded-lg bg-white outline-none focus:border-emerald-500"
            >
              <option value="">All Types</option>
              <option value="asset">Asset</option>
              <option value="liability">Liability</option>
              <option value="equity">Equity</option>
              <option value="income">Income</option>
              <option value="expense">Expense</option>
            </select>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead><tr className="bg-slate-50 border-b border-slate-200 text-xs uppercase tracking-wider text-slate-600"><th className="px-4 py-3">Code</th><th className="px-4 py-3">Account Name</th><th className="px-4 py-3">Type</th><th className="px-4 py-3 text-right">Opening Balance</th><th className="px-4 py-3">Status</th></tr></thead>
              <tbody className="divide-y divide-slate-100">
                {accounts
                  .filter((a) => (!accountTypeFilter || a.type === accountTypeFilter) && (!searchQuery.trim() || `${a.code} ${a.name}`.toLowerCase().includes(searchQuery.trim().toLowerCase())))
                  .map(account => (
                  <tr key={account._id} className="hover:bg-slate-50"><td className="px-4 py-3 font-mono font-semibold text-slate-700">{account.code}</td><td className="px-4 py-3"><p className="font-semibold text-sm text-slate-800">{account.name}</p>{account.subType && <p className="text-xs text-slate-400">{account.subType}</p>}</td><td className="px-4 py-3"><span className={`px-2 py-1 rounded-full text-xs font-semibold capitalize ${typeClass(account.type)}`}>{account.type}</span></td><td className="px-4 py-3 text-right font-semibold text-slate-800">₹{Number(account.openingBalance || 0).toLocaleString()} <span className="text-xs text-slate-400">{account.openingBalanceType}</span></td><td className="px-4 py-3"><span className={`px-2 py-1 rounded-full text-xs font-semibold ${account.status === 'active' ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600'}`}>{account.status}</span></td></tr>
                ))}
                {!accounts.length && <tr><td colSpan="5" className="p-8 text-center text-sm text-slate-400">No accounts found</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      ) : activeTab === 'vouchers' ? (
        <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead><tr className="bg-slate-50 border-b border-slate-200 text-xs uppercase tracking-wider text-slate-600"><th className="px-4 py-3">Voucher</th><th className="px-4 py-3">Date</th><th className="px-4 py-3">Type</th><th className="px-4 py-3">Narration</th><th className="px-4 py-3">Status</th><th className="px-4 py-3 text-right">Actions</th></tr></thead>
              <tbody className="divide-y divide-slate-100">
                {vouchers.map(voucher => (
                  <tr key={voucher._id} className="hover:bg-slate-50"><td className="px-4 py-3 font-mono font-semibold text-slate-800">{voucher.voucherNumber}</td><td className="px-4 py-3 text-sm text-slate-600">{new Date(voucher.voucherDate).toLocaleDateString()}</td><td className="px-4 py-3 text-sm text-slate-600 capitalize">{voucher.voucherType}</td><td className="px-4 py-3 text-sm text-slate-600 max-w-xs truncate">{voucher.narration || '—'}</td><td className="px-4 py-3"><span className={`px-2 py-1 rounded-full text-xs font-semibold ${statusClass(voucher.status)}`}>{voucher.status}</span></td><td className="px-4 py-3 text-right space-x-2">{voucher.status === 'draft' && <button onClick={() => setConfirmAction({ mode: 'post', voucher })} className="text-sm font-semibold text-emerald-700 px-2 py-1 hover:bg-emerald-50 rounded">Post</button>}{voucher.status !== 'cancelled' && <button onClick={() => setConfirmAction({ mode: 'cancel', voucher })} className="text-sm font-semibold text-rose-600 px-2 py-1 hover:bg-rose-50 rounded">{voucher.status === 'posted' ? 'Reverse' : 'Cancel'}</button>}</td></tr>
                ))}
                {!vouchers.length && <tr><td colSpan="6" className="p-8 text-center text-sm text-slate-400">No vouchers found</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      ) : activeTab === 'ledger' ? (
        <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead><tr className="bg-slate-50 border-b border-slate-200 text-xs uppercase tracking-wider text-slate-600"><th className="px-4 py-3">Date</th><th className="px-4 py-3">Account</th><th className="px-4 py-3">Voucher</th><th className="px-4 py-3 text-right">Debit</th><th className="px-4 py-3 text-right">Credit</th><th className="px-4 py-3 text-right">Running Balance</th></tr></thead>
              <tbody className="divide-y divide-slate-100">
                {ledger.map(entry => (
                  <tr key={entry._id}>
                    <td className="px-4 py-3 text-sm text-slate-600">{new Date(entry.voucherDate).toLocaleDateString()}</td>
                    <td className="px-4 py-3"><p className="font-semibold text-sm text-slate-800">{entry.account?.name}</p><p className="text-xs text-slate-400 font-mono">{entry.account?.code}</p></td>
                    <td className="px-4 py-3 text-sm font-mono text-slate-700">{entry.voucherNumber}</td>
                    <td className="px-4 py-3 text-right text-sm text-slate-700">₹{Number(entry.debit || 0).toLocaleString()}</td>
                    <td className="px-4 py-3 text-right text-sm text-slate-700">₹{Number(entry.credit || 0).toLocaleString()}</td>
                    <td className="px-4 py-3 text-right text-sm font-bold text-slate-900">₹{Number(entry.runningBalance || 0).toLocaleString()}</td>
                  </tr>
                ))}
                {!ledger.length && <tr><td colSpan="6" className="p-8 text-center text-sm text-slate-400">No posted ledger entries found</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      ) : activeTab === 'trial' ? (
        <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
          <div className="p-4 border-b border-slate-200 flex justify-between"><h2 className="font-bold text-slate-800">Trial Balance</h2><span className={`text-xs font-semibold px-2 py-1 rounded-full ${trialBalance.balanced ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'}`}>{trialBalance.balanced ? 'Balanced' : 'Out of Balance'}</span></div>
          <div className="overflow-x-auto"><table className="w-full text-left border-collapse"><thead><tr className="bg-slate-50 text-xs uppercase tracking-wider text-slate-600"><th className="px-4 py-3">Account</th><th className="px-4 py-3 text-right">Debit</th><th className="px-4 py-3 text-right">Credit</th></tr></thead><tbody className="divide-y divide-slate-100">{trialBalance.rows.map(row => <tr key={row.accountId}><td className="px-4 py-3"><p className="font-semibold text-sm text-slate-800">{row.name}</p><p className="text-xs text-slate-400 font-mono">{row.code}</p></td><td className="px-4 py-3 text-right text-sm">₹{Number(row.debit).toLocaleString()}</td><td className="px-4 py-3 text-right text-sm">₹{Number(row.credit).toLocaleString()}</td></tr>)}<tr className="bg-slate-50 font-bold"><td className="px-4 py-3">Total</td><td className="px-4 py-3 text-right">₹{Number(trialBalance.totalDebit).toLocaleString()}</td><td className="px-4 py-3 text-right">₹{Number(trialBalance.totalCredit).toLocaleString()}</td></tr></tbody></table></div>
        </div>
      ) : activeTab === 'profit' ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden"><div className="p-4 border-b border-slate-200"><h2 className="font-bold text-slate-800">Income</h2></div><div className="p-4 space-y-3">{profitLoss.income.map(row => <div key={row.code} className="flex justify-between text-sm"><span className="text-slate-600">{row.name}</span><span className="font-semibold text-slate-900">₹{Number(row.amount).toLocaleString()}</span></div>)}<div className="flex justify-between pt-3 border-t border-slate-200 font-bold"><span>Total Income</span><span className="text-emerald-700">₹{Number(profitLoss.totalIncome).toLocaleString()}</span></div></div></div>
          <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden"><div className="p-4 border-b border-slate-200"><h2 className="font-bold text-slate-800">Expenses</h2></div><div className="p-4 space-y-3">{profitLoss.expenses.map(row => <div key={row.code} className="flex justify-between text-sm"><span className="text-slate-600">{row.name}</span><span className="font-semibold text-slate-900">₹{Number(row.amount).toLocaleString()}</span></div>)}<div className="flex justify-between pt-3 border-t border-slate-200 font-bold"><span>Total Expenses</span><span className="text-rose-700">₹{Number(profitLoss.totalExpenses).toLocaleString()}</span></div></div></div>
          <div className="lg:col-span-2 bg-emerald-50 border border-emerald-200 rounded-xl p-5 flex justify-between items-center"><div><p className="text-xs font-semibold uppercase tracking-wider text-emerald-700">Net Profit / Loss</p><p className="text-2xl font-bold text-emerald-800 mt-1">₹{Number(profitLoss.netProfit).toLocaleString()}</p></div></div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {[['Assets', balanceSheet.assets, balanceSheet.totalAssets, 'text-emerald-700'], ['Liabilities', balanceSheet.liabilities, balanceSheet.totalLiabilities, 'text-rose-700'], ['Equity', balanceSheet.equity, balanceSheet.totalEquity, 'text-indigo-700']].map(([title, rows, total, colorClass]) => (
            <div key={title} className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
              <div className="p-4 border-b border-slate-200"><h2 className="font-bold text-slate-800">{title}</h2></div>
              <div className="p-4 space-y-3">{rows.map(row => <div key={row.code} className="flex justify-between text-sm"><span className="text-slate-600">{row.name}</span><span className="font-semibold text-slate-900">₹{Number(row.amount).toLocaleString()}</span></div>)}</div>
              <div className="p-4 border-t border-slate-100 flex justify-between font-bold"><span>Total</span><span className={colorClass}>₹{Number(total).toLocaleString()}</span></div>
            </div>
          ))}
        </div>
      )}

      {accountModal && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-lg">
            <div className="p-5 border-b border-slate-100 flex justify-between"><h2 className="text-lg font-bold">Create Account</h2><button onClick={() => setAccountModal(false)} className="text-slate-400 text-xl">&times;</button></div>
            <form onSubmit={createAccount} className="p-5 space-y-4">
              <div className="grid grid-cols-2 gap-3"><div><label className="block text-xs font-semibold text-slate-700 mb-1.5">Account Code *</label><input required value={accountForm.code} onChange={event => setAccountForm({...accountForm, code: event.target.value.toUpperCase()})} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono" /></div><div><label className="block text-xs font-semibold text-slate-700 mb-1.5">Account Name *</label><input required value={accountForm.name} onChange={event => setAccountForm({...accountForm, name: event.target.value})} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg" /></div></div>
              <div className="grid grid-cols-2 gap-3"><div><label className="block text-xs font-semibold text-slate-700 mb-1.5">Type</label><select value={accountForm.type} onChange={event => setAccountForm({...accountForm, type: event.target.value})} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"><option value="asset">Asset</option><option value="liability">Liability</option><option value="equity">Equity</option><option value="income">Income</option><option value="expense">Expense</option></select></div><div><label className="block text-xs font-semibold text-slate-700 mb-1.5">Sub Type</label><input value={accountForm.subType} onChange={event => setAccountForm({...accountForm, subType: event.target.value})} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg" /></div></div>
              <div className="grid grid-cols-2 gap-3"><div><label className="block text-xs font-semibold text-slate-700 mb-1.5">Opening Balance</label><input type="number" value={accountForm.openingBalance} onChange={event => setAccountForm({...accountForm, openingBalance: event.target.value})} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg" /></div><div><label className="block text-xs font-semibold text-slate-700 mb-1.5">Balance Side</label><select value={accountForm.openingBalanceType} onChange={event => setAccountForm({...accountForm, openingBalanceType: event.target.value})} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"><option value="debit">Debit</option><option value="credit">Credit</option></select></div></div>
              <div><label className="block text-xs font-semibold text-slate-700 mb-1.5">Description</label><textarea value={accountForm.description} onChange={event => setAccountForm({...accountForm, description: event.target.value})} rows="2" className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg" /></div>
              <div className="flex justify-end gap-2 pt-4 border-t border-slate-100"><button type="button" onClick={() => setAccountModal(false)} className="px-4 py-2 text-sm font-semibold text-slate-600">Cancel</button><button type="submit" className="px-4 py-2 bg-emerald-600 text-white rounded-lg text-sm font-semibold">Create Account</button></div>
            </form>
          </div>
        </div>
      )}

      {voucherModal && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-5xl max-h-[92vh] overflow-y-auto">
            <div className="p-5 border-b border-slate-100 flex justify-between sticky top-0 bg-white z-10"><h2 className="text-lg font-bold">Create Journal Voucher</h2><button onClick={() => setVoucherModal(false)} className="text-slate-400 text-xl">&times;</button></div>
            <form onSubmit={createVoucher} className="p-5 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3"><div><label className="block text-xs font-semibold text-slate-700 mb-1.5">Date</label><input type="date" value={voucherForm.voucherDate} onChange={event => setVoucherForm({...voucherForm, voucherDate: event.target.value})} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg" /></div><div><label className="block text-xs font-semibold text-slate-700 mb-1.5">Type</label><select value={voucherForm.voucherType} onChange={event => setVoucherForm({...voucherForm, voucherType: event.target.value})} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"><option value="journal">Journal</option><option value="payment">Payment</option><option value="receipt">Receipt</option><option value="contra">Contra</option><option value="adjustment">Adjustment</option></select></div><div><label className="block text-xs font-semibold text-slate-700 mb-1.5">Reference</label><input value={voucherForm.referenceNumber} onChange={event => setVoucherForm({...voucherForm, referenceNumber: event.target.value})} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg" /></div><div><label className="block text-xs font-semibold text-slate-700 mb-1.5">Initial Status</label><select value={voucherForm.status} onChange={event => setVoucherForm({...voucherForm, status: event.target.value})} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"><option value="draft">Draft</option><option value="posted">Post immediately</option></select></div></div>
              <div className="border border-slate-200 rounded-xl overflow-hidden">
                <div className="p-3 bg-slate-50 border-b border-slate-200 flex justify-between"><h3 className="text-sm font-bold">Voucher Lines</h3><button type="button" onClick={() => setVoucherForm({...voucherForm, lines: [...voucherForm.lines, {...emptyLine}]})} className="text-xs font-semibold text-emerald-700">+ Add Line</button></div>
                <div className="p-3 space-y-3">
                  {voucherForm.lines.map((line, index) => (
                    <div key={index} className="grid grid-cols-1 sm:grid-cols-[2fr_120px_120px_1fr_40px] gap-2">
                      <select value={line.account} onChange={event => updateLine(index, 'account', event.target.value)} className="px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"><option value="">Select account</option>{accounts.map(account => <option key={account._id} value={account._id}>{account.code} • {account.name}</option>)}</select>
                      <input type="number" min="0" value={line.debit} onChange={event => updateLine(index, 'debit', event.target.value)} className="px-3 py-2 text-sm border border-slate-200 rounded-lg" placeholder="Debit" />
                      <input type="number" min="0" value={line.credit} onChange={event => updateLine(index, 'credit', event.target.value)} className="px-3 py-2 text-sm border border-slate-200 rounded-lg" placeholder="Credit" />
                      <input value={line.description} onChange={event => updateLine(index, 'description', event.target.value)} className="px-3 py-2 text-sm border border-slate-200 rounded-lg" placeholder="Line description" />
                      <button type="button" disabled={voucherForm.lines.length <= 2} onClick={() => setVoucherForm({...voucherForm, lines: voucherForm.lines.filter((_, lineIndex) => lineIndex !== index)})} className="text-rose-600 disabled:opacity-30">×</button>
                    </div>
                  ))}
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3"><div><p className="text-xs font-semibold text-slate-500">Total Debit</p><p className="text-lg font-bold text-slate-900">₹{totals.debit.toLocaleString()}</p></div><div><p className="text-xs font-semibold text-slate-500">Total Credit</p><p className={`text-lg font-bold ${Math.abs(totals.debit - totals.credit) < 0.001 ? 'text-emerald-700' : 'text-rose-700'}`}>₹{totals.credit.toLocaleString()}</p></div></div>
              <div><label className="block text-xs font-semibold text-slate-700 mb-1.5">Narration</label><textarea value={voucherForm.narration} onChange={event => setVoucherForm({...voucherForm, narration: event.target.value})} rows="2" className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg" /></div>
              <div className="flex justify-end gap-2 pt-4 border-t border-slate-100"><button type="button" onClick={() => setVoucherModal(false)} className="px-4 py-2 text-sm font-semibold text-slate-600">Cancel</button><button type="submit" className="px-4 py-2 bg-emerald-600 text-white rounded-lg text-sm font-semibold">Save Voucher</button></div>
            </form>
          </div>
        </div>
      )}
      {confirmAction && (
        <div
          className="fixed inset-0 bg-black/40 backdrop-blur-xs flex items-center justify-center z-50 p-4"
          onClick={() => !confirming && setConfirmAction(null)}
        >
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm p-6" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-lg font-bold text-slate-900 text-center">
              {confirmAction.mode === 'post' ? 'Post Voucher?' : confirmAction.voucher.status === 'posted' ? 'Reverse Voucher?' : 'Cancel Voucher?'}
            </h3>
            <p className="text-sm text-slate-500 text-center mt-1.5 mb-6">
              {confirmAction.mode === 'post'
                ? `Post voucher ${confirmAction.voucher.voucherNumber} to the ledger?`
                : `Are you sure you want to ${confirmAction.voucher.status === 'posted' ? 'reverse' : 'cancel'} voucher ${confirmAction.voucher.voucherNumber}?`}
            </p>
            <div className="flex gap-3">
              <button
                type="button"
                disabled={confirming}
                onClick={() => setConfirmAction(null)}
                className="flex-1 py-2.5 text-sm font-semibold text-slate-600 border border-slate-200 rounded-xl hover:bg-slate-50"
              >
                Back
              </button>
              <button
                type="button"
                disabled={confirming}
                onClick={executeConfirmAction}
                className={`flex-1 py-2.5 text-sm font-semibold text-white rounded-xl ${confirmAction.mode === 'post' ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-rose-600 hover:bg-rose-700'} disabled:opacity-60`}
              >
                {confirming ? 'Processing...' : confirmAction.mode === 'post' ? 'Post' : confirmAction.voucher.status === 'posted' ? 'Reverse' : 'Cancel Voucher'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Accounting;
