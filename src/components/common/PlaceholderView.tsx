import React from 'react';

export function PlaceholderView({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-xl font-bold text-slate-900">{title}</h2>
        {description && <p className="text-sm text-slate-500 mt-1">{description}</p>}
      </div>
      <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs">
        {children || <p className="text-sm text-slate-500">This section is available from the sidebar and is ready for data.</p>}
      </div>
    </div>
  );
}
