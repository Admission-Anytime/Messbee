import { useEffect, useState } from 'react';
import { Icon } from '@iconify/react';
import { Link } from 'react-router-dom';

export default function CommerceLinks({ links, isActive, onSelect, searching }) {
  const active = links.find(link => isActive(link.path))?.group;
  const [opened, setOpened] = useState(active);
  useEffect(() => { setOpened(active); }, [active]);

  function itemLink(item, indent) {
    return <Link key={item.path} to={item.path} onClick={onSelect} aria-current={isActive(item.path) ? 'page' : undefined}
      className={`flex items-center gap-2 rounded-lg py-2 pr-2 text-[13px] ${indent ? 'pl-6' : 'pl-2'} ${isActive(item.path) ? 'bg-emerald-50 font-semibold text-emerald-800' : 'text-slate-600 hover:bg-slate-50'}`}>
      <Icon icon={item.icon} className="h-4 w-4 shrink-0" />
      {item.title}
    </Link>;
  }

  return [...new Set(links.map(link => link.group))].map(group => {
    const entries = links.filter(link => link.group === group);
    if (group === 'Overview') return itemLink({ ...entries[0], title: searching ? 'Overview · Stock Logs' : 'Overview' }, false);
    const expanded = searching || opened === group;
    return (
      <div key={group}>
        <button type="button" aria-expanded={expanded} disabled={searching} onClick={() => setOpened(expanded ? null : group)}
          className={`flex w-full items-center gap-2 rounded-lg px-2 py-2 text-[13px] font-semibold hover:bg-slate-50 ${active === group ? 'text-emerald-700' : 'text-slate-700'}`}>
          <Icon icon={entries[0].groupIcon} className="h-4 w-4" />
          {group}
          {!searching && <Icon icon={expanded ? 'feather:chevron-up' : 'feather:chevron-down'} className="ml-auto h-4 w-4" />}
        </button>
        {expanded && entries.map(link => itemLink(link, true))}
      </div>
    );
  });
}
