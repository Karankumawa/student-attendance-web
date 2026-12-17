import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Users,
  Calendar,
  CheckCircle,
  CheckCircle2,
  BookOpen,
  ArrowRight,
  Clock,
  MapPin,
  AlertTriangle,
  Sparkles,
  ClipboardList,
  FileSpreadsheet,
  UserPlus,
  MessageSquare,
  BarChart3,
  RefreshCw,
  TrendingUp,
  Layers,
  GraduationCap,
  Activity,
} from 'lucide-react';
import axiosClient from '../api/axiosClient';
import { parseTimeToMinutes, getLocalDateString } from '../utils/dateUtils';

const CURRENT_YEAR = new Date().getFullYear();
const ACADEMIC_YEAR_LABEL = `Academic Year ${CURRENT_YEAR}-${CURRENT_YEAR + 1}`;

const getGreeting = (minutes) => {
  if (minutes < 12 * 60) return 'Good Morning';
  if (minutes < 17 * 60) return 'Good Afternoon';
  return 'Good Evening';
};

const getClassStatus = (startTime, endTime, currentMinutes) => {
  const startMin = parseTimeToMinutes(startTime);
  const endMin = parseTimeToMinutes(endTime);

  if (currentMinutes >= startMin && currentMinutes <= endMin) {
    return {
      status: 'ongoing',
      label: 'Live Lecture Now',
      badge: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      dot: 'bg-emerald-500 animate-ping',
      dotSolid: 'bg-emerald-500',
    };
  }
  if (currentMinutes < startMin) {
    return {
      status: 'upcoming',
      label: 'Upcoming',
      badge: 'bg-indigo-50 text-indigo-700 border-indigo-200',
      dot: 'bg-indigo-500',
      dotSolid: 'bg-indigo-500',
    };
  }
  return {
    status: 'completed',
    label: 'Concluded',
    badge: 'bg-slate-100 text-slate-600 border-slate-200',
    dot: 'bg-slate-400',
    dotSolid: 'bg-slate-400',
  };
};

const formatDisplayDate = (dateStr) => {
  if (!dateStr) return '';
  const match = String(dateStr).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return dateStr;
  const parsed = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  if (Number.isNaN(parsed.getTime())) return dateStr;
  return parsed.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
};

const LiveClock = React.memo(() => {
  const [time, setTime] = useState(() =>
    new Date().toLocaleTimeString('en-IN', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true,
    })
  );

  useEffect(() => {
    const timer = setInterval(() => {
      setTime(
        new Date().toLocaleTimeString('en-IN', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
          hour12: true,
        })
      );
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  return (
    <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 backdrop-blur-md text-emerald-200 text-xs font-semibold border border-white/15 font-mono">
      <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
      <span>{time}</span>
    </div>
  );
});

const AttendanceRing = React.memo(({ percentage = 0 }) => {
  const clamped = Math.max(0, Math.min(100, Number(percentage) || 0));
  const radius = 38;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (clamped / 100) * circumference;

  return (
    <div className="relative w-24 h-24 flex items-center justify-center shrink-0">
      <svg className="w-24 h-24 -rotate-90" viewBox="0 0 96 96" aria-hidden="true">
        <circle
          cx="48"
          cy="48"
          r={radius}
          fill="none"
          stroke="rgba(255,255,255,0.12)"
          strokeWidth="8"
        />
        <circle
          cx="48"
          cy="48"
          r={radius}
          fill="none"
          stroke="url(#dashboardRingGrad)"
          strokeWidth="8"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          className="transition-all duration-700 ease-out"
        />
        <defs>
          <linearGradient id="dashboardRingGrad" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#34d399" />
            <stop offset="100%" stopColor="#818cf8" />
          </linearGradient>
        </defs>
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="text-xl font-extrabold text-white tracking-tight leading-none">
          {clamped}%
        </span>
        <span className="text-[9px] font-bold uppercase tracking-wider text-indigo-200 mt-1">
          Overall
        </span>
      </div>
    </div>
  );
});

export const DashboardView = ({
  setActiveView,
  setSelectedAttendanceSession,
  setSelectedNoteId,
  setStudentAction,
}) => {
  const [stats, setStats] = useState(null);
  const [defaulters, setDefaulters] = useState([]);
  const [recentNotes, setRecentNotes] = useState([]);
  const [recentSessions, setRecentSessions] = useState([]);
  const [semesterBreakdown, setSemesterBreakdown] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [fetchError, setFetchError] = useState('');
  const [currentMinutes, setCurrentMinutes] = useState(() => {
    const now = new Date();
    return now.getHours() * 60 + now.getMinutes();
  });

  useEffect(() => {
    const timer = setInterval(() => {
      const now = new Date();
      setCurrentMinutes(now.getHours() * 60 + now.getMinutes());
    }, 30000);
    return () => clearInterval(timer);
  }, []);

  const fetchDashboardData = useCallback(async ({ silent = false } = {}) => {
    try {
      if (silent) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setFetchError('');
      const statsRes = await axiosClient.get('/attendance/dashboard-stats');
      if (statsRes.data?.success) {
        setStats(statsRes.data.stats);
        setDefaulters(Array.isArray(statsRes.data.defaulters) ? statsRes.data.defaulters : []);
        setRecentNotes(Array.isArray(statsRes.data.recentNotes) ? statsRes.data.recentNotes : []);
        setRecentSessions(
          Array.isArray(statsRes.data.recentSessions) ? statsRes.data.recentSessions : []
        );
        setSemesterBreakdown(
          Array.isArray(statsRes.data.semesterBreakdown) ? statsRes.data.semesterBreakdown : []
        );
      }
    } catch (error) {
      console.error('Error fetching dashboard data:', error);
      setFetchError('Unable to load live metrics right now. Please try refreshing.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchDashboardData();
  }, [fetchDashboardData]);

  const handleQuickAttendance = useCallback(
    (classSlot) => {
      setSelectedAttendanceSession?.({
        subject: classSlot.subject,
        semester: classSlot.semester,
        date: classSlot.date || getLocalDateString(),
      });
      setActiveView('attendance');
    },
    [setActiveView, setSelectedAttendanceSession]
  );

  const todaysScheduleMeta = useMemo(() => {
    const classes = stats?.todaysClasses || [];
    const sessionKeys = new Set(
      (stats?.todaysAttendanceSessions || []).map(
        (s) =>
          `${String(s.subject || '').trim().toLowerCase()}::${String(s.semester || '')
            .trim()
            .toLowerCase()}`
      )
    );

    let liveCount = 0;
    let upcomingCount = 0;
    let completedCount = 0;
    let markedCount = 0;
    const enriched = [];

    for (const item of classes) {
      const statusInfo = getClassStatus(item.startTime, item.endTime, currentMinutes);
      if (statusInfo.status === 'ongoing') liveCount += 1;
      else if (statusInfo.status === 'upcoming') upcomingCount += 1;
      else completedCount += 1;

      const slotKey = `${String(item.subject || '').trim().toLowerCase()}::${String(
        item.semester || ''
      )
        .trim()
        .toLowerCase()}`;
      const isMarkedToday = Boolean(item.isMarkedToday || sessionKeys.has(slotKey));
      if (isMarkedToday) markedCount += 1;

      enriched.push({
        ...item,
        statusInfo,
        isMarkedToday,
      });
    }

    return {
      classes: enriched,
      liveCount,
      upcomingCount,
      completedCount,
      markedCount,
    };
  }, [stats, currentMinutes]);

  if (loading) {
    return (
      <div className="space-y-6 animate-fade-in pb-10">
        <div className="h-52 rounded-3xl bg-slate-200/70 animate-pulse" />
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-36 rounded-3xl bg-white border border-slate-200/70 animate-pulse" />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 h-96 rounded-3xl bg-white border border-slate-200/70 animate-pulse" />
          <div className="lg:col-span-5 h-96 rounded-3xl bg-white border border-slate-200/70 animate-pulse" />
        </div>
      </div>
    );
  }

  const totalStudents = stats?.totalStudents ?? 0;
  const todaysClassesCount = stats?.todaysClassesCount ?? 0;
  const todaysAttendanceCount = stats?.todaysAttendanceCount ?? 0;
  const averageAttendance = stats?.averageAttendance ?? 0;
  const complianceRate = stats?.complianceRate ?? 100;
  const compliantCount = stats?.compliantCount ?? 0;
  const defaulterCount = stats?.defaulterCount ?? defaulters.length;
  const totalSessions = stats?.totalSessions ?? 0;
  const totalSubjects = stats?.totalSubjects ?? 0;
  const totalNotes = stats?.totalNotes ?? 0;
  const pendingQueries = stats?.pendingQueries ?? 0;

  const scheduleCompletionPct =
    todaysClassesCount > 0
      ? Math.min(100, Math.round((todaysScheduleMeta.markedCount / todaysClassesCount) * 100))
      : 0;

  const kpiCards = [
    {
      title: 'Enrolled Students',
      value: totalStudents,
      badge: `${compliantCount} >=75%`,
      badgeClass: 'bg-blue-50 text-blue-700 border-blue-100',
      subtext: `${defaulterCount} below threshold`,
      progress: totalStudents > 0 ? Math.min(100, complianceRate) : 100,
      barColor: 'bg-gradient-to-r from-blue-500 to-indigo-600',
      icon: Users,
      iconBg: 'bg-blue-50 text-blue-600 group-hover:bg-blue-600 group-hover:text-white',
      accent: 'via-blue-500',
      action: () => setActiveView('students'),
    },
    {
      title: `Today's Classes`,
      value: todaysClassesCount,
      badge:
        todaysScheduleMeta.liveCount > 0
          ? `${todaysScheduleMeta.liveCount} Live Now`
          : stats?.currentDay || 'Today',
      badgeClass:
        todaysScheduleMeta.liveCount > 0
          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
          : 'bg-violet-50 text-violet-700 border-violet-100',
      subtext: `${todaysScheduleMeta.markedCount} of ${todaysClassesCount} marked today`,
      progress: scheduleCompletionPct,
      barColor: 'bg-gradient-to-r from-violet-500 to-purple-600',
      icon: Calendar,
      iconBg: 'bg-violet-50 text-violet-600 group-hover:bg-violet-600 group-hover:text-white',
      accent: 'via-violet-500',
      action: () => setActiveView('timetable'),
    },
    {
      title: 'Average Attendance',
      value: `${averageAttendance}%`,
      badge: `${todaysAttendanceCount} Today`,
      badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-100',
      subtext: `${totalSessions} total sessions recorded`,
      progress: averageAttendance,
      barColor: 'bg-gradient-to-r from-emerald-500 to-teal-500',
      icon: TrendingUp,
      iconBg: 'bg-emerald-50 text-emerald-600 group-hover:bg-emerald-600 group-hover:text-white',
      accent: 'via-emerald-500',
      action: () => {
        setSelectedAttendanceSession?.({ tab: 'summary' });
        setActiveView('attendance');
      },
    },
    {
      title: 'Courses & Notes',
      value: totalSubjects,
      badge: pendingQueries > 0 ? `${pendingQueries} Pending Queries` : `${totalNotes} Notes`,
      badgeClass:
        pendingQueries > 0
          ? 'bg-amber-50 text-amber-700 border-amber-200'
          : 'bg-amber-50 text-amber-700 border-amber-100',
      subtext: `${totalNotes} study materials published`,
      progress: totalSubjects > 0 ? Math.min(100, Math.round((totalNotes / Math.max(totalSubjects, 1)) * 50)) : 0,
      barColor: 'bg-gradient-to-r from-amber-500 to-orange-500',
      icon: BookOpen,
      iconBg: 'bg-amber-50 text-amber-600 group-hover:bg-amber-600 group-hover:text-white',
      accent: 'via-amber-500',
      action: () => setActiveView(pendingQueries > 0 ? 'queries' : 'subjects'),
    },
  ];

  return (
    <div className="space-y-6 animate-fade-in pb-12">
      {fetchError && (
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{fetchError}</span>
          </div>
          <button
            type="button"
            onClick={() => fetchDashboardData({ silent: true })}
            className="px-3 py-1 rounded-lg bg-rose-600 text-white hover:bg-rose-700 transition-colors cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}

      {/* Executive Command Hero */}
      <section className="relative overflow-hidden rounded-[1.75rem] bg-gradient-to-br from-[#090f1d] via-[#131d3b] to-[#1e1b4b] text-white p-6 sm:p-8 shadow-xl border border-slate-800/80">
        <div
          className="absolute -top-24 -right-16 w-80 h-80 bg-indigo-500/20 rounded-full blur-3xl pointer-events-none"
          aria-hidden="true"
        />
        <div
          className="absolute -bottom-24 left-1/3 w-72 h-72 bg-emerald-500/10 rounded-full blur-3xl pointer-events-none"
          aria-hidden="true"
        />

        <div className="relative z-10 flex flex-col xl:flex-row xl:items-center justify-between gap-6">
          {/* Left Hero Copy + Actions */}
          <div className="max-w-2xl space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 backdrop-blur-md text-indigo-200 text-xs font-semibold border border-white/15">
                <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                <span>{ACADEMIC_YEAR_LABEL}</span>
              </div>
              <LiveClock />
              {stats?.todayDateString && (
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/5 text-slate-200 text-xs font-semibold border border-white/10">
                  <Calendar className="w-3.5 h-3.5 text-indigo-300" />
                  <span>
                    {stats.currentDay}, {formatDisplayDate(stats.todayDateString)}
                  </span>
                </div>
              )}
            </div>

            <div>
              <h1 className="text-2xl sm:text-3xl lg:text-[2.1rem] font-extrabold tracking-tight text-white leading-tight">
                {getGreeting(currentMinutes)}, Professor!
              </h1>
              <p className="text-slate-300 text-sm mt-2 leading-relaxed font-medium">
                You have{' '}
                <span className="font-bold text-white bg-indigo-500/30 px-2 py-0.5 rounded-md border border-indigo-400/30">
                  {todaysClassesCount} {todaysClassesCount === 1 ? 'lecture' : 'lectures'}
                </span>{' '}
                scheduled for {stats?.currentDay || 'today'} and{' '}
                <span className="font-bold text-emerald-200 bg-emerald-500/20 px-2 py-0.5 rounded-md border border-emerald-400/25">
                  {todaysAttendanceCount} {todaysAttendanceCount === 1 ? 'session' : 'sessions'} logged
                </span>{' '}
                today
                {pendingQueries > 0 ? (
                  <>
                    , plus{' '}
                    <button
                      type="button"
                      onClick={() => setActiveView('queries')}
                      className="font-bold text-amber-200 bg-amber-500/20 hover:bg-amber-500/30 px-2 py-0.5 rounded-md border border-amber-400/30 transition-colors cursor-pointer"
                    >
                      {pendingQueries} pending {pendingQueries === 1 ? 'query' : 'queries'}
                    </button>
                  </>
                ) : (
                  '.'
                )}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => {
                  setSelectedAttendanceSession?.(null);
                  setActiveView('attendance');
                }}
                className="px-5 py-2.5 rounded-xl bg-white text-slate-900 hover:bg-indigo-50 font-bold text-xs sm:text-sm shadow-lg transition-all duration-200 flex items-center gap-2 cursor-pointer active:scale-95"
              >
                <ClipboardList className="w-4 h-4 text-indigo-600" />
                <span>Mark Attendance</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveView('timetable')}
                className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white font-bold text-xs sm:text-sm border border-white/15 backdrop-blur-md transition-all duration-200 flex items-center gap-2 cursor-pointer active:scale-95"
              >
                <Calendar className="w-4 h-4 text-indigo-200" />
                <span>Weekly Schedule</span>
              </button>
              <button
                type="button"
                onClick={() => fetchDashboardData({ silent: true })}
                disabled={refreshing}
                title="Refresh live metrics"
                className="px-3.5 py-2.5 rounded-xl bg-white/5 hover:bg-white/15 text-slate-200 font-semibold text-xs border border-white/10 transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
                <span className="hidden sm:inline">{refreshing ? 'Syncing...' : 'Refresh'}</span>
              </button>
            </div>
          </div>

          {/* Right Live Faculty Telemetry Card */}
          <div className="bg-white/10 backdrop-blur-xl border border-white/15 rounded-2xl p-4 sm:p-5 flex items-center gap-5 shrink-0 shadow-inner">
            <AttendanceRing percentage={averageAttendance} />
            <div className="grid grid-cols-1 gap-2.5 min-w-[165px]">
              <div className="flex items-center justify-between gap-4 text-xs">
                <span className="text-slate-300 font-medium">&gt;= 75% Compliance</span>
                <span className="font-extrabold text-emerald-300">{complianceRate}%</span>
              </div>
              <div className="flex items-center justify-between gap-4 text-xs">
                <span className="text-slate-300 font-medium">Sessions Logged</span>
                <span className="font-extrabold text-white">{totalSessions}</span>
              </div>
              <button
                type="button"
                onClick={() => setActiveView('queries')}
                className="flex items-center justify-between gap-4 text-xs pt-2 border-t border-white/10 hover:text-amber-200 transition-colors cursor-pointer text-left"
              >
                <span className="text-slate-300 font-medium">Pending Queries</span>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                    pendingQueries > 0
                      ? 'bg-amber-400 text-slate-950'
                      : 'bg-emerald-500/20 text-emerald-200'
                  }`}
                >
                  {pendingQueries > 0 ? `${pendingQueries} Open` : 'Clear'}
                </span>
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Live Metrics Bento Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 sm:gap-5">
        {kpiCards.map((card) => {
          const Icon = card.icon;
          return (
            <button
              key={card.title}
              type="button"
              onClick={card.action}
              className="group relative bg-white rounded-3xl p-5 sm:p-6 border border-slate-200/85 shadow-xs hover:shadow-xl hover:-translate-y-0.5 transition-all duration-300 cursor-pointer flex flex-col justify-between text-left overflow-hidden"
            >
              <div
                className={`absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-transparent ${card.accent} to-transparent opacity-0 group-hover:opacity-100 transition-opacity`}
              />

              <div className="flex items-start justify-between gap-3 w-full">
                <div className="min-w-0">
                  <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">
                    {card.title}
                  </span>
                  <div className="text-3xl font-extrabold text-slate-900 tracking-tight mt-2">
                    {card.value}
                  </div>
                </div>
                <div
                  className={`p-3 rounded-2xl transition-all duration-300 group-hover:scale-105 shrink-0 ${card.iconBg}`}
                >
                  <Icon className="w-5 h-5" />
                </div>
              </div>

              <div className="mt-4 w-full space-y-2.5">
                <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${card.barColor}`}
                    style={{ width: `${Math.max(4, Math.min(100, card.progress))}%` }}
                  />
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs text-slate-600 font-medium truncate">{card.subtext}</span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold border shrink-0 ${card.badgeClass}`}
                  >
                    {card.badge}
                  </span>
                </div>
              </div>
            </button>
          );
        })}
      </section>

      {/* Core Workspace: Today's Classes + Faculty Summary & Watchlist */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left 7 Cols: Today's Classes Live Schedule */}
        <div className="lg:col-span-7 bg-white rounded-3xl border border-slate-200/85 p-5 sm:p-7 shadow-xs flex flex-col">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
            <div>
              <h2 className="text-lg font-extrabold text-slate-900 flex items-center gap-2.5">
                <span className="p-2 rounded-xl bg-indigo-50 text-indigo-600">
                  <Clock className="w-4 h-4" />
                </span>
                <span>Today&apos;s Classes ({stats?.currentDay || 'Today'})</span>
              </h2>
              <p className="text-xs text-slate-500 mt-1 font-medium">
                Live class statuses synced with your weekly timetable and today&apos;s roster
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {todaysScheduleMeta.liveCount > 0 && (
                <span className="px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 text-[11px] font-bold border border-emerald-200">
                  {todaysScheduleMeta.liveCount} Live
                </span>
              )}
              {todaysScheduleMeta.upcomingCount > 0 && (
                <span className="px-2.5 py-1 rounded-full bg-indigo-50 text-indigo-700 text-[11px] font-bold border border-indigo-200">
                  {todaysScheduleMeta.upcomingCount} Upcoming
                </span>
              )}
              {todaysScheduleMeta.completedCount > 0 && (
                <span className="px-2.5 py-1 rounded-full bg-slate-100 text-slate-600 text-[11px] font-bold border border-slate-200">
                  {todaysScheduleMeta.completedCount} Done
                </span>
              )}
              <button
                type="button"
                onClick={() => setActiveView('timetable')}
                className="text-xs font-bold text-indigo-600 hover:text-indigo-800 flex items-center gap-1 transition-colors px-3 py-1.5 rounded-xl hover:bg-indigo-50 cursor-pointer"
              >
                <span>Timetable</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {todaysScheduleMeta.classes.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center py-14 px-6 text-center rounded-2xl bg-slate-50/70 border border-dashed border-slate-200">
              <div className="w-12 h-12 rounded-2xl bg-white border border-slate-200 flex items-center justify-center mb-3 shadow-2xs">
                <Calendar className="w-6 h-6 text-indigo-500" />
              </div>
              <p className="text-sm font-bold text-slate-800">
                No lectures scheduled for {stats?.currentDay || 'today'}
              </p>
              <p className="text-xs text-slate-500 mt-1 max-w-sm">
                Add timetable slots to track live lectures, room allocations, and one-click attendance.
              </p>
              <button
                type="button"
                onClick={() => setActiveView('timetable')}
                className="mt-4 px-4 py-2 bg-indigo-600 text-white rounded-xl text-xs font-bold hover:bg-indigo-700 transition-colors cursor-pointer shadow-sm"
              >
                Manage Timetable
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {todaysScheduleMeta.classes.map((item) => {
                const { statusInfo, isMarkedToday } = item;
                const timeParts = (item.startTime || '').trim().split(' ');
                return (
                  <div
                    key={item._id}
                    className={`flex flex-col sm:flex-row sm:items-center justify-between p-4 rounded-2xl border transition-all gap-4 group ${
                      statusInfo.status === 'ongoing'
                        ? 'border-emerald-200 bg-emerald-50/35 hover:bg-white hover:shadow-md'
                        : 'border-slate-100 bg-slate-50/70 hover:bg-white hover:border-indigo-200 hover:shadow-md'
                    }`}
                  >
                    <div className="flex items-start gap-3.5 min-w-0">
                      <div
                        className={`w-13 h-13 rounded-2xl font-extrabold text-xs flex flex-col items-center justify-center shrink-0 border shadow-2xs ${
                          statusInfo.status === 'ongoing'
                            ? 'bg-emerald-600 text-white border-emerald-500'
                            : 'bg-white text-indigo-700 border-indigo-100'
                        }`}
                      >
                        <span>{timeParts[0]}</span>
                        {timeParts[1] && (
                          <span
                            className={`text-[10px] font-bold ${
                              statusInfo.status === 'ongoing' ? 'text-emerald-100' : 'text-indigo-400'
                            }`}
                          >
                            {timeParts[1]}
                          </span>
                        )}
                      </div>

                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h4 className="text-sm font-bold text-slate-900 group-hover:text-indigo-600 transition-colors leading-snug">
                            {item.subject}
                          </h4>
                          <span
                            className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${statusInfo.badge}`}
                          >
                            <span className={`w-1.5 h-1.5 rounded-full ${statusInfo.dot}`} />
                            {statusInfo.label}
                          </span>
                          {isMarkedToday && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                              <CheckCircle2 className="w-3 h-3" />
                              Marked
                            </span>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 mt-1.5 text-xs text-slate-600 font-medium">
                          <span className="flex items-center gap-1">
                            <Clock className="w-3.5 h-3.5 text-slate-400" />
                            {item.startTime} - {item.endTime}
                          </span>
                          <span className="text-slate-300">•</span>
                          <span className="flex items-center gap-1">
                            <MapPin className="w-3.5 h-3.5 text-slate-400" />
                            {item.roomNumber}
                          </span>
                          <span className="px-2 py-0.5 rounded-md bg-slate-200/70 text-slate-700 text-[10px] font-bold">
                            {item.semester}
                          </span>
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleQuickAttendance(item)}
                      className={`self-start sm:self-center px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer shrink-0 ${
                        isMarkedToday
                          ? 'bg-slate-900 hover:bg-slate-800 text-white shadow-xs'
                          : 'bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm shadow-indigo-200'
                      }`}
                    >
                      <ClipboardList className="w-3.5 h-3.5" />
                      <span>{isMarkedToday ? 'Update Roster' : 'Take Attendance'}</span>
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Right 5 Cols: Faculty Summary & Watchlist */}
        <div className="lg:col-span-5 flex flex-col gap-6">
          {/* Faculty Summary: Semester Health */}
          <div className="bg-white rounded-3xl border border-slate-200/85 p-5 sm:p-6 shadow-xs">
            <div className="flex items-center justify-between gap-2 mb-4">
              <div>
                <h2 className="text-lg font-extrabold text-slate-900 flex items-center gap-2">
                  <span className="p-2 rounded-xl bg-violet-50 text-violet-600">
                    <GraduationCap className="w-4 h-4" />
                  </span>
                  <span>Faculty Summary</span>
                </h2>
                <p className="text-xs text-slate-500 mt-1 font-medium">
                  Semester attendance health &amp; institutional snapshot
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveView('reports')}
                className="text-xs font-bold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 px-3 py-1.5 rounded-xl flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>Reports</span>
              </button>
            </div>

            {semesterBreakdown.length === 0 ? (
              <div className="py-8 text-center rounded-2xl bg-slate-50 border border-slate-100">
                <Layers className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                <p className="text-xs font-bold text-slate-600">No semester roster data yet</p>
              </div>
            ) : (
              <div className="space-y-3">
                {semesterBreakdown.slice(0, 5).map((row) => {
                  const barColor =
                    row.avgAttendance >= 75
                      ? 'bg-emerald-500'
                      : row.avgAttendance >= 65
                        ? 'bg-amber-500'
                        : 'bg-rose-500';
                  const pctBadge =
                    row.avgAttendance >= 75
                      ? 'text-emerald-700 bg-emerald-50'
                      : row.avgAttendance >= 65
                        ? 'text-amber-700 bg-amber-50'
                        : 'text-rose-700 bg-rose-50';

                  return (
                    <div
                      key={row.semester}
                      className="p-3 rounded-2xl bg-slate-50/75 border border-slate-100 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="font-bold text-slate-800 truncate">{row.semester}</span>
                          <span className="text-[10px] font-semibold text-slate-500">
                            {row.studentCount} students
                          </span>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          {row.defaulters > 0 && (
                            <span className="text-[10px] font-bold text-rose-600">
                              {row.defaulters} at risk
                            </span>
                          )}
                          <span className={`px-2 py-0.5 rounded-md text-[11px] font-extrabold ${pctBadge}`}>
                            {row.avgAttendance}%
                          </span>
                        </div>
                      </div>
                      <div className="h-1.5 rounded-full bg-slate-200/80 overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-500 ${barColor}`}
                          style={{ width: `${Math.max(3, Math.min(100, row.avgAttendance))}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="grid grid-cols-3 gap-2.5 mt-4 pt-4 border-t border-slate-100">
              <div className="p-2.5 rounded-xl bg-slate-50 text-center">
                <div className="text-sm font-extrabold text-slate-900">{totalSubjects}</div>
                <div className="text-[10px] font-semibold text-slate-500">Courses</div>
              </div>
              <div className="p-2.5 rounded-xl bg-slate-50 text-center">
                <div className="text-sm font-extrabold text-slate-900">{totalSessions}</div>
                <div className="text-[10px] font-semibold text-slate-500">Sessions</div>
              </div>
              <div className="p-2.5 rounded-xl bg-slate-50 text-center">
                <div className="text-sm font-extrabold text-slate-900">{totalNotes}</div>
                <div className="text-[10px] font-semibold text-slate-500">Notes</div>
              </div>
            </div>
          </div>

          {/* Attendance Watchlist (<75%) */}
          <div className="bg-white rounded-3xl border border-slate-200/85 p-5 sm:p-6 shadow-xs flex-1 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between gap-2 mb-3">
                <h2 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
                  <span className="p-2 rounded-xl bg-amber-50 text-amber-600">
                    <AlertTriangle className="w-4 h-4" />
                  </span>
                  <span>Attendance Watchlist</span>
                </h2>
                <span className="px-2.5 py-1 rounded-full bg-rose-50 text-rose-700 text-[10px] font-bold border border-rose-100">
                  &lt; 75% Threshold
                </span>
              </div>

              {defaulters.length === 0 ? (
                <div className="py-8 text-center bg-emerald-50/60 rounded-2xl border border-emerald-100">
                  <CheckCircle className="w-8 h-8 text-emerald-600 mx-auto mb-2" />
                  <p className="text-xs font-bold text-emerald-800">Full Compliance</p>
                  <p className="text-[11px] text-emerald-600 mt-0.5">
                    All evaluated students meet or exceed 75%.
                  </p>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {defaulters.map((stud) => (
                    <button
                      key={stud._id}
                      type="button"
                      onClick={() => {
                        setSelectedAttendanceSession?.({ tab: 'summary' });
                        setActiveView('attendance');
                      }}
                      className="w-full text-left p-3 rounded-2xl border border-slate-100 bg-slate-50/70 hover:bg-white hover:border-indigo-200 transition-all flex items-center justify-between gap-3 cursor-pointer"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-slate-900 truncate">{stud.name}</div>
                        <div className="text-[11px] text-slate-500 font-mono mt-0.5 truncate">
                          {stud.rollNumber} • {stud.semester}
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="text-xs font-extrabold text-rose-600">{stud.percentage}%</div>
                        <div className="text-[10px] text-slate-500 font-medium">
                          {stud.attendedClasses}/{stud.totalClasses} classes
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => {
                setSelectedAttendanceSession?.({ tab: 'summary' });
                setActiveView('attendance');
              }}
              className="mt-4 w-full py-2.5 px-4 rounded-xl bg-slate-100/90 hover:bg-slate-200 text-slate-700 text-xs font-bold transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <span>Inspect Defaulter Analytics</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </section>

      {/* Bottom Operational Row: Quick Launchpad + Recent Sessions & Course Notes */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left 7 Cols: Quick Workspace Launchpad & Recent Sessions */}
        <div className="lg:col-span-7 space-y-6">
          <div className="bg-white rounded-3xl border border-slate-200/85 p-5 sm:p-6 shadow-xs">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
                <span className="p-2 rounded-xl bg-indigo-50 text-indigo-600">
                  <Activity className="w-4 h-4" />
                </span>
                <span>Quick Faculty Actions</span>
              </h2>
              <span className="text-[11px] font-semibold text-slate-500">One-click workspace shortcuts</span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <button
                type="button"
                onClick={() => {
                  setSelectedAttendanceSession?.(null);
                  setActiveView('attendance');
                }}
                className="flex flex-col gap-2.5 p-3.5 rounded-2xl bg-slate-50/80 hover:bg-indigo-50/80 border border-slate-200/70 hover:border-indigo-200 transition-all group cursor-pointer text-left"
              >
                <div className="p-2 rounded-xl bg-indigo-100/80 text-indigo-600 group-hover:bg-indigo-600 group-hover:text-white transition-colors w-fit">
                  <ClipboardList className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-xs font-bold text-slate-800 group-hover:text-indigo-700">
                    Mark Attendance
                  </div>
                  <div className="text-[10px] text-slate-500 font-medium">Daily roster</div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  setSelectedAttendanceSession?.({ tab: 'summary' });
                  setActiveView('attendance');
                }}
                className="flex flex-col gap-2.5 p-3.5 rounded-2xl bg-slate-50/80 hover:bg-violet-50/80 border border-slate-200/70 hover:border-violet-200 transition-all group cursor-pointer text-left"
              >
                <div className="p-2 rounded-xl bg-violet-100/80 text-violet-600 group-hover:bg-violet-600 group-hover:text-white transition-colors w-fit">
                  <BarChart3 className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-xs font-bold text-slate-800 group-hover:text-violet-700">
                    Analytics
                  </div>
                  <div className="text-[10px] text-slate-500 font-medium">Compliance stats</div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setActiveView('reports')}
                className="flex flex-col gap-2.5 p-3.5 rounded-2xl bg-slate-50/80 hover:bg-emerald-50/80 border border-slate-200/70 hover:border-emerald-200 transition-all group cursor-pointer text-left"
              >
                <div className="p-2 rounded-xl bg-emerald-100/80 text-emerald-600 group-hover:bg-emerald-600 group-hover:text-white transition-colors w-fit">
                  <FileSpreadsheet className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-xs font-bold text-slate-800 group-hover:text-emerald-700">
                    Export Excel
                  </div>
                  <div className="text-[10px] text-slate-500 font-medium">Official sheets</div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  setStudentAction?.('add');
                  setActiveView('students');
                }}
                className="flex flex-col justify-between gap-2.5 p-3.5 rounded-2xl bg-gradient-to-br from-indigo-600 to-violet-700 hover:from-indigo-500 hover:to-violet-600 text-white shadow-sm hover:shadow-md transition-all group cursor-pointer text-left"
              >
                <div className="p-2 rounded-xl bg-white/15 text-white w-fit">
                  <UserPlus className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-xs font-extrabold">Register Student</div>
                  <div className="text-[10px] text-indigo-100 font-medium">Issue portal ID</div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setActiveView('students')}
                className="flex flex-col gap-2.5 p-3.5 rounded-2xl bg-slate-50/80 hover:bg-sky-50/80 border border-slate-200/70 hover:border-sky-200 transition-all group cursor-pointer text-left"
              >
                <div className="p-2 rounded-xl bg-sky-100/80 text-sky-600 group-hover:bg-sky-600 group-hover:text-white transition-colors w-fit">
                  <Users className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-xs font-bold text-slate-800 group-hover:text-sky-700">
                    Student Roster
                  </div>
                  <div className="text-[10px] text-slate-500 font-medium">Profiles &amp; IDs</div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setActiveView('queries')}
                className="relative flex flex-col gap-2.5 p-3.5 rounded-2xl bg-slate-50/80 hover:bg-rose-50/80 border border-slate-200/70 hover:border-rose-200 transition-all group cursor-pointer text-left"
              >
                {pendingQueries > 0 && (
                  <span className="absolute top-3 right-3 px-1.5 py-0.5 rounded-full bg-amber-500 text-white text-[9px] font-extrabold">
                    {pendingQueries}
                  </span>
                )}
                <div className="p-2 rounded-xl bg-rose-100/80 text-rose-600 group-hover:bg-rose-600 group-hover:text-white transition-colors w-fit">
                  <MessageSquare className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-xs font-bold text-slate-800 group-hover:text-rose-700">
                    Student Queries
                  </div>
                  <div className="text-[10px] text-slate-500 font-medium">Requests &amp; replies</div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setActiveView('subjects')}
                className="flex flex-col gap-2.5 p-3.5 rounded-2xl bg-slate-50/80 hover:bg-purple-50/80 border border-slate-200/70 hover:border-purple-200 transition-all group cursor-pointer text-left"
              >
                <div className="p-2 rounded-xl bg-purple-100/80 text-purple-600 group-hover:bg-purple-600 group-hover:text-white transition-colors w-fit">
                  <BookOpen className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-xs font-bold text-slate-800 group-hover:text-purple-700">
                    Subjects
                  </div>
                  <div className="text-[10px] text-slate-500 font-medium">Courses &amp; credits</div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setActiveView('notes')}
                className="flex flex-col gap-2.5 p-3.5 rounded-2xl bg-slate-50/80 hover:bg-amber-50/80 border border-slate-200/70 hover:border-amber-200 transition-all group cursor-pointer text-left"
              >
                <div className="p-2 rounded-xl bg-amber-100/80 text-amber-600 group-hover:bg-amber-600 group-hover:text-white transition-colors w-fit">
                  <BookOpen className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-xs font-bold text-slate-800 group-hover:text-amber-700">
                    Course Notes
                  </div>
                  <div className="text-[10px] text-slate-500 font-medium">Syllabus &amp; links</div>
                </div>
              </button>
            </div>
          </div>

          {recentSessions.length > 0 && (
            <div className="bg-white rounded-3xl border border-slate-200/85 p-5 sm:p-6 shadow-xs">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
                  <span className="p-2 rounded-xl bg-emerald-50 text-emerald-600">
                    <ClipboardList className="w-4 h-4" />
                  </span>
                  <span>Recent Attendance Activity</span>
                </h2>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedAttendanceSession?.({ tab: 'summary' });
                    setActiveView('attendance');
                  }}
                  className="text-xs font-bold text-indigo-600 hover:text-indigo-800 flex items-center gap-1 cursor-pointer"
                >
                  <span>Full History</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {recentSessions.map((sess) => (
                  <button
                    key={sess._id}
                    type="button"
                    onClick={() => handleQuickAttendance(sess)}
                    className="p-3.5 rounded-2xl border border-slate-100 bg-slate-50/70 hover:bg-white hover:border-indigo-200 transition-all text-left flex items-center justify-between gap-3 cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-900 truncate">{sess.subject}</div>
                      <div className="text-[11px] text-slate-500 font-medium mt-0.5 truncate">
                        {sess.semester} • {formatDisplayDate(sess.date)}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <span
                        className={`inline-block px-2 py-0.5 rounded-lg text-[11px] font-extrabold ${
                          sess.rate >= 75
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-amber-50 text-amber-700'
                        }`}
                      >
                        {sess.rate}%
                      </span>
                      <div className="text-[10px] text-slate-500 font-mono mt-0.5">
                        {sess.presentCount}/{sess.totalCount}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Right 5 Cols: Recent Course Materials & Notes */}
        <div className="lg:col-span-5 bg-white rounded-3xl border border-slate-200/85 p-5 sm:p-6 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
                  <span className="p-2 rounded-xl bg-amber-50 text-amber-600">
                    <BookOpen className="w-4 h-4" />
                  </span>
                  <span>Recent Study Notes</span>
                </h2>
                <p className="text-xs text-slate-500 mt-1 font-medium">
                  Latest materials published for students
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveView('notes')}
                className="text-xs font-bold text-indigo-600 hover:text-indigo-800 flex items-center gap-1 transition-colors px-2.5 py-1.5 rounded-xl hover:bg-indigo-50 cursor-pointer"
              >
                <span>All Notes</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {recentNotes.length === 0 ? (
              <div className="py-12 text-center rounded-2xl bg-slate-50/70 border border-dashed border-slate-200">
                <BookOpen className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                <p className="text-xs font-bold text-slate-600">No study notes uploaded yet.</p>
                <button
                  type="button"
                  onClick={() => setActiveView('notes')}
                  className="mt-3 px-3.5 py-1.5 rounded-xl bg-indigo-600 text-white text-xs font-bold hover:bg-indigo-700 cursor-pointer"
                >
                  Publish First Note
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                {recentNotes.map((note) => (
                  <button
                    key={note._id}
                    type="button"
                    onClick={() => {
                      setSelectedNoteId?.(note._id);
                      setActiveView('notes');
                    }}
                    className="w-full text-left p-4 rounded-2xl border border-slate-100 hover:border-indigo-200 bg-slate-50/70 hover:bg-white hover:shadow-md transition-all cursor-pointer flex flex-col justify-between group"
                  >
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <span className="px-2 py-0.5 text-[10px] font-bold rounded-lg bg-indigo-50 text-indigo-700 border border-indigo-100">
                        {note.subject}
                      </span>
                      <span className="text-[10px] text-slate-500 font-semibold">
                        {note.semester}
                      </span>
                    </div>
                    <h4 className="text-xs font-bold text-slate-900 group-hover:text-indigo-600 transition-colors line-clamp-1 mb-1">
                      {note.title}
                    </h4>
                    <p className="text-[11px] text-slate-600 line-clamp-2 leading-relaxed">
                      {(note.content || '').replace(/[#*`_]/g, '')}
                    </p>
                    <div className="mt-3 pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-indigo-600 font-bold">
                      <span>Open resource</span>
                      <ArrowRight className="w-3 h-3 group-hover:translate-x-1 transition-transform" />
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
};

export default DashboardView;
