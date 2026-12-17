import React, { useState } from 'react';
import { Menu, Calendar, LogOut } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export const Navbar = ({ activeView, setIsMobileOpen }) => {
  const { user, logout } = useAuth();

  const getTitle = () => {
    switch (activeView) {
      case 'dashboard':
        return { title: 'Dashboard Overview', subtitle: 'Live metrics, today\'s classes, and faculty summary' };
      case 'attendance':
        return { title: 'Attendance Management', subtitle: 'Record student attendance and inspect compliance rates' };
      case 'reports':
        return { title: 'Attendance Reports', subtitle: 'Export past years and semester student attendance directly into Excel format' };
      case 'students':
        return { title: 'Student Register', subtitle: 'Register and manage student profiles and portal accounts' };
      case 'queries':
        return { title: 'Student Queries & Messages', subtitle: 'Review profile change requests and messages submitted by students' };
      case 'subjects':
        return { title: 'Subjects & Courses', subtitle: 'Manage academic courses, syllabus codes, and credit schemes' };
      case 'timetable':
        return { title: 'Timetable & Schedule', subtitle: 'Plan and organize weekly class periods and lecture halls' };
      case 'notes':
        return { title: 'Notes & Study Material', subtitle: 'Publish lecture notes, summaries, and downloadable references' };
      default:
        return { title: 'Faculty Portal', subtitle: 'College Management System' };
    }
  };

  const { title, subtitle } = getTitle();

  const [currentDate] = useState(() =>
    new Date().toLocaleDateString('en-US', {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    })
  );

  return (
    <header className="sticky top-0 z-30 h-[76px] bg-white/85 backdrop-blur-xl border-b border-slate-200/75 px-4 md:px-8 flex items-center justify-between transition-all shadow-2xs">
      {/* Left: Mobile Toggle & Page Title */}
      <div className="flex items-center gap-3 md:gap-4 min-w-0">
        <button
          onClick={() => setIsMobileOpen(true)}
          className="p-2 -ml-2 text-slate-700 hover:text-indigo-600 rounded-xl hover:bg-slate-100/80 md:hidden transition-colors cursor-pointer shrink-0"
          aria-label="Open navigation menu"
        >
          <Menu className="w-6 h-6" />
        </button>

        <div className="min-w-0">
          <div className="flex items-center gap-2 mb-0.5">
            <span className="inline-flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider text-indigo-600 bg-indigo-50 px-2 py-0.5 rounded-md border border-indigo-100">
              <span className="w-1.5 h-1.5 rounded-full bg-indigo-500" />
              SNITN Portal
            </span>
            <span className="text-slate-300 hidden sm:inline">/</span>
            <span className="text-[11px] font-semibold text-slate-500 capitalize truncate hidden sm:inline">
              {activeView}
            </span>
          </div>
          <div className="flex items-baseline gap-3 min-w-0">
            <h2 className="text-lg sm:text-xl font-extrabold text-slate-900 tracking-tight leading-tight truncate">
              {title}
            </h2>
            <p className="text-xs text-slate-500 hidden xl:block font-medium truncate max-w-md">
              — {subtitle}
            </p>
          </div>
        </div>
      </div>

      {/* Right: Live Sync, Date badge, User Pill & Quick Logout */}
      <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
        <div className="hidden lg:flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-50 text-slate-700 text-xs font-semibold border border-slate-200/80">
          <Calendar className="w-3.5 h-3.5 text-indigo-600" />
          <span>{currentDate}</span>
        </div>

        {/* User Profile Chip */}
        <div className="hidden sm:flex items-center gap-2.5 pl-2 pr-3 py-1 rounded-xl bg-slate-50/90 border border-slate-200/80">
          <div className="w-7 h-7 rounded-lg bg-gradient-to-tr from-indigo-600 to-violet-600 text-white font-extrabold text-xs flex items-center justify-center shrink-0 shadow-xs">
            {user?.name?.slice(0, 1).toUpperCase() || 'A'}
          </div>
          <div className="text-left leading-none">
            <p className="text-xs font-bold text-slate-800 truncate max-w-[120px]">
              {user?.name || 'Faculty Admin'}
            </p>
            <span className="text-[10px] font-bold text-emerald-600 uppercase tracking-wider">
              Faculty Admin
            </span>
          </div>
        </div>

        <button
          onClick={logout}
          className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-slate-600 hover:text-rose-600 hover:bg-rose-50 text-xs font-bold transition-all border border-slate-200/90 hover:border-rose-200 cursor-pointer active:scale-95"
          title="Log out of session"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Logout</span>
        </button>
      </div>
    </header>
  );
};

export default Navbar;
