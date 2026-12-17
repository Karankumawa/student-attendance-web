import React, { useState, useEffect } from 'react';
import {
  LayoutDashboard,
  ClipboardCheck,
  Users,
  CalendarClock,
  BookOpenCheck,
  FileSpreadsheet,
  LogOut,
  ChevronRight,
  ShieldCheck,
  BookOpen,
  X,
  MessageSquare,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import axiosClient from '../api/axiosClient';
import SnitLogo from './SnitLogo';

const NAV_SECTIONS = [
  {
    heading: 'Overview & Classes',
    items: [
      { id: 'dashboard', label: 'Dashboard Overview', icon: LayoutDashboard },
      { id: 'attendance', label: 'Take & View Attendance', icon: ClipboardCheck, badge: 'Live' },
      { id: 'timetable', label: 'Timetable Manager', icon: CalendarClock, badge: 'Weekly' },
    ],
  },
  {
    heading: 'Students & Reports',
    items: [
      { id: 'students', label: 'Student Register', icon: Users },
      { id: 'reports', label: 'Attendance Reports', icon: FileSpreadsheet, badge: 'Excel' },
      { id: 'queries', label: 'Student Queries', icon: MessageSquare },
    ],
  },
  {
    heading: 'Curriculum & Notes',
    items: [
      { id: 'subjects', label: 'Subjects & Courses', icon: BookOpen },
      { id: 'notes', label: 'Notes & Materials', icon: BookOpenCheck },
    ],
  },
];

export const Sidebar = ({ activeView, setActiveView, isMobileOpen, setIsMobileOpen }) => {
  const { user, logout } = useAuth();
  const [pendingCount, setPendingCount] = useState(0);

  useEffect(() => {
    let isMounted = true;
    const fetchPendingQueries = async () => {
      try {
        const res = await axiosClient.get('/student-queries/stats');
        if (isMounted && res.data?.stats?.pending !== undefined) {
          setPendingCount(res.data.stats.pending);
        }
      } catch {
        // Ignore unauthorized or offline errors
      }
    };

    fetchPendingQueries();
    const interval = setInterval(() => {
      if (!document.hidden) {
        fetchPendingQueries();
      }
    }, 30000); // 30s auto-refresh when tab is visible
    const handleVisibilityChange = () => {
      if (!document.hidden) {
        fetchPendingQueries();
      }
    };
    const handleQueriesUpdated = (event) => {
      if (event?.detail?.pending !== undefined) {
        setPendingCount(event.detail.pending);
        return;
      }
      fetchPendingQueries();
    };
    window.addEventListener('queries:updated', handleQueriesUpdated);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      isMounted = false;
      clearInterval(interval);
      window.removeEventListener('queries:updated', handleQueriesUpdated);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, []);

  const handleNavClick = (viewId) => {
    setActiveView(viewId);
    if (setIsMobileOpen) {
      setIsMobileOpen(false);
    }
  };

  return (
    <>
      {/* Mobile Backdrop */}
      {isMobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-950/60 backdrop-blur-xs md:hidden transition-opacity duration-300"
          onClick={() => setIsMobileOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Sidebar Container */}
      <aside
        className={`fixed top-0 bottom-0 left-0 z-40 w-72 bg-[#090f1d] border-r border-slate-800/80 text-white flex flex-col justify-between transition-transform duration-300 ease-in-out md:translate-x-0 shadow-2xl overflow-hidden ${
          isMobileOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div
          className="absolute -top-24 -left-24 w-64 h-64 rounded-full bg-indigo-600/15 blur-3xl pointer-events-none"
          aria-hidden="true"
        />

        {/* Brand / Logo */}
        <div className="flex-1 flex flex-col min-h-0 relative z-10">
          <div className="h-[76px] px-6 border-b border-slate-800/75 flex items-center justify-between bg-[#090f1d]/90 backdrop-blur-md shrink-0">
            <div className="flex items-center gap-3.5">
              <div className="p-1.5 rounded-2xl bg-gradient-to-br from-indigo-500/20 to-violet-500/10 border border-indigo-400/25 shadow-inner">
                <SnitLogo className="w-9 h-9" size={36} />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h1 className="font-extrabold text-white text-xl tracking-tight leading-none">
                    SNIT
                  </h1>
                  <span
                    className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/25 text-[9px] font-bold text-emerald-300 uppercase tracking-wider"
                    title="System Online"
                  >
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                    Online
                  </span>
                </div>
                <p className="text-[11px] font-semibold text-slate-400 mt-1 uppercase tracking-wider">
                  Faculty Workspace
                </p>
              </div>
            </div>

            {/* Mobile Close Button */}
            <button
              onClick={() => setIsMobileOpen(false)}
              className="md:hidden p-2 text-slate-400 hover:text-white rounded-xl hover:bg-slate-900 transition-colors cursor-pointer"
              aria-label="Close navigation sidebar"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Navigation Links */}
          <div className="p-4 space-y-5 overflow-y-auto flex-1 no-scrollbar">
            {NAV_SECTIONS.map((section) => (
              <div key={section.heading} className="space-y-1">
                <div className="px-3 pb-1 text-[10px] font-extrabold text-slate-500 uppercase tracking-widest flex items-center justify-between">
                  <span>{section.heading}</span>
                </div>
                {section.items.map((item) => {
                  const Icon = item.icon;
                  const isActive = activeView === item.id;
                  return (
                    <button
                      key={item.id}
                      onClick={() => handleNavClick(item.id)}
                      className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl font-medium text-[13px] transition-all duration-200 group cursor-pointer relative overflow-hidden ${
                        isActive
                          ? 'bg-gradient-to-r from-indigo-600 via-indigo-600 to-violet-600 text-white shadow-lg shadow-indigo-950/60 font-semibold ring-1 ring-white/20'
                          : 'text-slate-400 hover:text-slate-100 hover:bg-slate-900/90'
                      }`}
                    >
                      {isActive && (
                        <span className="absolute left-0 top-1/2 -translate-y-1/2 w-1 h-5 rounded-r-full bg-white/90" />
                      )}
                      <div className="flex items-center gap-3 min-w-0">
                        <Icon
                          className={`w-[18px] h-[18px] transition-transform duration-200 group-hover:scale-110 shrink-0 ${
                            isActive ? 'text-white' : 'text-slate-400 group-hover:text-indigo-400'
                          }`}
                        />
                        <span className="truncate">{item.label}</span>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {item.id === 'queries' ? (
                          pendingCount > 0 ? (
                            <span
                              className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full shadow-xs flex items-center gap-1 ${
                                isActive
                                  ? 'bg-amber-400 text-slate-950 font-black'
                                  : 'bg-amber-500 text-white animate-pulse'
                              }`}
                            >
                              <span className="w-1.5 h-1.5 rounded-full bg-white" />
                              <span>{pendingCount}</span>
                            </span>
                          ) : null
                        ) : item.badge && !isActive ? (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-slate-900/90 text-indigo-300 border border-slate-800">
                            {item.badge}
                          </span>
                        ) : null}
                        <ChevronRight
                          className={`w-3.5 h-3.5 transition-transform ${
                            isActive
                              ? 'text-white/90 translate-x-0.5'
                              : 'text-slate-600 opacity-0 group-hover:opacity-100 group-hover:text-slate-300'
                          }`}
                        />
                      </div>
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
        </div>

        {/* Bottom Profile & Logout Card */}
        <div className="p-4 border-t border-slate-800/70 bg-[#090f1d]/95 backdrop-blur-md relative z-10">
          <div className="p-3 rounded-2xl bg-slate-900/90 border border-slate-800/90 mb-2.5 shadow-inner">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white font-extrabold text-sm flex items-center justify-center shrink-0 shadow-md shadow-indigo-500/20">
                {user?.name?.slice(0, 2).toUpperCase() || 'FA'}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <p className="text-xs font-bold text-slate-100 truncate leading-tight">
                    {user?.name || 'Faculty Admin'}
                  </p>
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" title="Verified Faculty Admin" />
                </div>
                <p className="text-[11px] text-slate-400 truncate mt-0.5">{user?.email || 'admin@college.edu'}</p>
              </div>
            </div>
          </div>

          <button
            onClick={logout}
            className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-rose-500/30 text-rose-300 hover:text-white hover:bg-rose-600/20 text-xs font-bold transition-all cursor-pointer active:scale-98"
          >
            <LogOut className="w-4 h-4" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>
    </>
  );
};

export default Sidebar;
