import React from 'react';

interface BadgeProps {
  children: React.ReactNode;
  variant?: 'slate' | 'blue' | 'green' | 'amber' | 'red' | 'purple' | 'emerald' | 'cyan';
  className?: string;
}

export function Badge({ children, variant = 'slate', className = '' }: BadgeProps) {
  const variantStyles = {
    slate: 'bg-slate-100 text-slate-700 border-slate-200/80',
    blue: 'bg-sky-50 text-sky-800 border-sky-200/80',
    green: 'bg-green-50 text-green-800 border-green-200/80',
    amber: 'bg-amber-50 text-amber-900 border-amber-200/80',
    red: 'bg-rose-50 text-rose-800 border-rose-200/80',
    purple: 'bg-violet-50 text-violet-800 border-violet-200/80',
    emerald: 'bg-emerald-50 text-emerald-800 border-emerald-200/80',
    cyan: 'bg-cyan-50 text-cyan-800 border-cyan-200/80',
  };

  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold tracking-wide uppercase border ${variantStyles[variant]} ${className}`}
    >
      {children}
    </span>
  );
}
