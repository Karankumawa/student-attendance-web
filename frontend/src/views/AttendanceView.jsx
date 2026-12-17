import React, { useState, useEffect, useCallback, useMemo, useRef, useDeferredValue } from 'react';
import {
  Save,
  CheckCheck,
  Search,
  Filter,
  BarChart3,
  ClipboardCheck,
  ArrowRight,
  Trash2,
  Clock,
  XCircle,
  X,
  Users,
  FileSpreadsheet,
  CheckCircle2,
  Eye,
  Sparkles,
  Printer,
  RefreshCw,
  Download,
  AlertTriangle,
  TrendingUp,
  Calendar,
  ShieldCheck,
} from 'lucide-react';
import axiosClient from '../api/axiosClient';
import ConfirmModal from '../components/ConfirmModal';
import { getLocalDateString } from '../utils/dateUtils';

const SEMESTERS = [
  'Semester 1',
  'Semester 2',
  'Semester 3',
  'Semester 4',
  'Semester 5',
  'Semester 6',
  'Semester 7',
  'Semester 8',
];

const getRecordStudentId = (rec) => String(rec?.studentId?._id || rec?.studentId || '');

const AttendanceRosterRow = React.memo(({ student, index, isPresent, onSetStatus }) => {
  const initial = student.name ? student.name.charAt(0).toUpperCase() : '?';

  return (
    <tr
      className={`hover:bg-slate-50/70 transition-colors ${
        !isPresent ? 'bg-rose-50/20' : ''
      }`}
    >
      <td className="py-3.5 px-6 text-xs text-slate-400 font-medium">
        {index + 1}
      </td>
      <td className="py-3.5 px-6 font-mono font-bold text-xs text-slate-900">
        {student.rollNumber}
      </td>
      <td className="py-3.5 px-6">
        <div className="flex items-center gap-2.5">
          <div className="w-7 h-7 rounded-lg bg-indigo-50 border border-indigo-100 text-indigo-700 font-bold text-xs flex items-center justify-center shrink-0">
            {initial}
          </div>
          <div className="font-bold text-slate-800">{student.name}</div>
        </div>
      </td>
      <td className="py-3.5 px-6 text-xs text-slate-500">
        {student.department}
      </td>
      <td className="py-3.5 px-6 text-center">
        <span
          className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold ${
            isPresent
              ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
              : 'bg-rose-50 text-rose-800 border border-rose-200'
          }`}
        >
          {isPresent ? (
            <>
              <span className="w-2 h-2 rounded-full bg-emerald-500" />
              <span>Present</span>
            </>
          ) : (
            <>
              <span className="w-2 h-2 rounded-full bg-rose-500" />
              <span>Absent</span>
            </>
          )}
        </span>
      </td>
      <td className="py-3.5 px-6 text-right">
        <div className="inline-flex rounded-xl p-1 bg-slate-100 border border-slate-200/80">
          <button
            type="button"
            onClick={() => onSetStatus(student._id, 'Present')}
            className={`px-3 py-1 text-xs font-bold rounded-lg transition-all cursor-pointer ${
              isPresent
                ? 'bg-emerald-600 text-white shadow-xs'
                : 'text-slate-600 hover:text-emerald-700'
            }`}
          >
            Present
          </button>
          <button
            type="button"
            onClick={() => onSetStatus(student._id, 'Absent')}
            className={`px-3 py-1 text-xs font-bold rounded-lg transition-all cursor-pointer ${
              !isPresent
                ? 'bg-rose-600 text-white shadow-xs'
                : 'text-slate-600 hover:text-rose-700'
            }`}
          >
            Absent
          </button>
        </div>
      </td>
    </tr>
  );
});

export const AttendanceView = ({ initialSession, onSessionConsumed, showToast, setActiveView }) => {
  const [activeTab, setActiveTab] = useState('take'); // 'take' or 'summary'

  // Dynamic Subjects from MongoDB database
  const [availableSubjects, setAvailableSubjects] = useState([]);

  // Take Attendance Controls
  const [date, setDate] = useState(
    initialSession?.date || getLocalDateString()
  );
  const [semester, setSemester] = useState(initialSession?.semester || 'Semester 1');
  const [subject, setSubject] = useState(initialSession?.subject || '');
  const [customSubject, setCustomSubject] = useState('');
  const effectiveSubject = subject === 'Other' ? customSubject.trim() : subject;

  // Attendance Roster State
  const [students, setStudents] = useState([]);
  const [records, setRecords] = useState({}); // { [studentId]: 'Present' | 'Absent' }
  const [rosterSearch, setRosterSearch] = useState('');
  const [rosterFilter, setRosterFilter] = useState('all'); // 'all' | 'present' | 'absent'
  const [isSavedSession, setIsSavedSession] = useState(false);
  const [loadingRoster, setLoadingRoster] = useState(false);
  const [saving, setSaving] = useState(false);

  // Summary / Percentage Tab State
  const [summaryData, setSummaryData] = useState([]);
  const [summarySemester, setSummarySemester] = useState('All');
  const [summarySearch, setSummarySearch] = useState('');
  const [summaryCategory, setSummaryCategory] = useState('all'); // 'all' | 'eligible' | 'warning' | 'defaulter'
  const [analyticsSubView, setAnalyticsSubView] = useState('both'); // 'both' | 'students' | 'sessions'
  const [historySearch, setHistorySearch] = useState('');
  const [loadingSummary, setLoadingSummary] = useState(false);

  // Past Sessions History & Delete Confirmation
  const [sessionsHistory, setSessionsHistory] = useState([]);
  const [totalSessionsCount, setTotalSessionsCount] = useState(0);
  const [sessionToDelete, setSessionToDelete] = useState(null);

  const deferredRosterSearch = useDeferredValue(rosterSearch);
  const deferredSummarySearch = useDeferredValue(summarySearch);
  const deferredHistorySearch = useDeferredValue(historySearch);

  // Load Session Inspection & In-Place Editing Modal State
  const [sessionDetailsModal, setSessionDetailsModal] = useState(null);
  const [modalRecords, setModalRecords] = useState({}); // { [studentId]: 'Present' | 'Absent' }
  const [modalSearch, setModalSearch] = useState('');
  const deferredModalSearch = useDeferredValue(modalSearch);
  const [modalSaving, setModalSaving] = useState(false);

  const openSessionDetails = (sess) => {
    setSessionDetailsModal(sess);
    const initialMap = {};
    (sess.records || []).forEach((r) => {
      const sId = getRecordStudentId(r);
      if (sId) initialMap[sId] = r.status;
    });
    setModalRecords(initialMap);
    setModalSearch('');
  };

  const handleSaveModalSession = async () => {
    if (!sessionDetailsModal) return;
    try {
      setModalSaving(true);
      const updatedRecords = (sessionDetailsModal.records || []).map((r) => {
        const sId = getRecordStudentId(r);
        return {
          studentId: sId,
          rollNumber: r.rollNumber,
          name: r.name,
          status: modalRecords[sId] === 'Present' ? 'Present' : 'Absent',
        };
      });

      const res = await axiosClient.put(`/attendance/${sessionDetailsModal._id}`, {
        records: updatedRecords,
      });

      if (res.data.success) {
        showToast?.({
          message: `Attendance session for "${sessionDetailsModal.subject}" on ${sessionDetailsModal.date} updated in database!`,
          type: 'success',
        });

        // Update active session modal records
        setSessionDetailsModal((prev) =>
          prev ? { ...prev, records: updatedRecords } : null
        );

        // Update sessions history list
        setSessionsHistory((prev) =>
          prev.map((s) =>
            s._id === sessionDetailsModal._id ? { ...s, records: updatedRecords } : s
          )
        );

        // If active session in take tab matches this session, sync records too
        if (
          date === sessionDetailsModal.date &&
          semester === sessionDetailsModal.semester &&
          effectiveSubject === sessionDetailsModal.subject
        ) {
          setRecords(modalRecords);
        }

        fetchSessionsHistory();
        fetchSummary();
      }
    } catch (err) {
      console.error('Error saving session details:', err);
      showToast?.({
        message: err.response?.data?.message || 'Failed to update attendance session',
        type: 'error',
      });
    } finally {
      setModalSaving(false);
    }
  };

  const [coursesSemester, setCoursesSemester] = useState(null);
  const pendingTargetSessionRef = useRef(
    initialSession && initialSession.tab !== 'summary' ? initialSession : null
  );
  const coursesRequestIdRef = useRef(0);
  const rosterRequestIdRef = useRef(0);
  const summaryRequestIdRef = useRef(0);
  const historyRequestIdRef = useRef(0);
  const semesterStudentsCacheRef = useRef(new Map());

  const applySubjectSelection = useCallback((targetSubject, subjs) => {
    if (!targetSubject) return;
    if (subjs.includes(targetSubject)) {
      setSubject(targetSubject);
      setCustomSubject('');
    } else {
      setSubject('Other');
      setCustomSubject(targetSubject);
    }
  }, []);

  // React to initialSession prop changes dynamically and consume once
  useEffect(() => {
    if (!initialSession) return;
    if (initialSession.tab === 'summary') {
      setActiveTab('summary');
      onSessionConsumed?.();
      return;
    }
    const targetSem = initialSession.semester || semester;
    pendingTargetSessionRef.current = {
      semester: targetSem,
      subject: initialSession.subject || '',
    };
    if (initialSession.date) setDate(initialSession.date);
    if (initialSession.semester) setSemester(initialSession.semester);
    if (coursesSemester === targetSem && initialSession.subject) {
      applySubjectSelection(initialSession.subject, availableSubjects);
      pendingTargetSessionRef.current = null;
    }
    setActiveTab('take');
    onSessionConsumed?.();
  }, [initialSession, coursesSemester, availableSubjects, semester, applySubjectSelection, onSessionConsumed]);

  const fetchSemesterCourses = useCallback(async () => {
    const requestId = ++coursesRequestIdRef.current;
    try {
      const res = await axiosClient.get('/subjects', { params: { semester } });
      if (requestId !== coursesRequestIdRef.current) return;
      if (res.data.success && res.data.data) {
        const subjs = res.data.data.map((s) => s.name);
        setAvailableSubjects(subjs);
        const pending = pendingTargetSessionRef.current;

        if (pending && pending.semester === semester && pending.subject) {
          applySubjectSelection(pending.subject, subjs);
          pendingTargetSessionRef.current = null;
        } else if (subjs.length > 0) {
          setSubject((currentSubject) => {
            if (currentSubject === 'Other') return currentSubject;
            if (!currentSubject || !subjs.includes(currentSubject)) {
              return subjs[0];
            }
            return currentSubject;
          });
        } else {
          setSubject((currentSubject) => (currentSubject === 'Other' ? currentSubject : ''));
        }
      }
    } catch (err) {
      console.warn('Could not load subjects from database:', err);
    } finally {
      if (requestId === coursesRequestIdRef.current) {
        setCoursesSemester(semester);
      }
    }
  }, [semester, applySubjectSelection]);

  useEffect(() => {
    fetchSemesterCourses();
  }, [fetchSemesterCourses]);

  const loadSessionAttendance = useCallback(async () => {
    // Wait until courses for the active semester have resolved to avoid redundant/stale requests
    if (coursesSemester !== semester) return;

    const activeSubject = subject === 'Other' ? customSubject.trim() : subject;
    const requestId = ++rosterRequestIdRef.current;
    const cachedStudents = semesterStudentsCacheRef.current.get(semester);

    try {
      setLoadingRoster(true);
      const [studentRes, attRes] = await Promise.all([
        cachedStudents
          ? Promise.resolve({ data: { data: cachedStudents } })
          : axiosClient.get('/students', { params: { semester } }),
        activeSubject.trim()
          ? axiosClient.get('/attendance', {
              params: { date, subject: activeSubject, semester },
            })
          : Promise.resolve({ data: { data: null } }),
      ]);

      if (requestId !== rosterRequestIdRef.current) return;

      const semesterStudents = studentRes.data.data || [];
      if (!cachedStudents) {
        semesterStudentsCacheRef.current.set(semester, semesterStudents);
      }
      setStudents(semesterStudents);

      if (!activeSubject.trim()) {
        const initialMap = {};
        semesterStudents.forEach((st) => {
          initialMap[st._id] = 'Absent';
        });
        setRecords(initialMap);
        setIsSavedSession(false);
        return;
      }

      const existingRecord = attRes.data?.data;
      const initialMap = {};

      if (existingRecord && !Array.isArray(existingRecord) && existingRecord.records && existingRecord.records.length > 0) {
        setIsSavedSession(true);
        existingRecord.records.forEach((rec) => {
          initialMap[rec.studentId] = rec.status;
        });

        semesterStudents.forEach((st) => {
          if (!initialMap[st._id]) {
            initialMap[st._id] = 'Absent';
          }
        });
      } else {
        setIsSavedSession(false);
        semesterStudents.forEach((st) => {
          initialMap[st._id] = 'Absent';
        });
      }

      setRecords(initialMap);
    } catch (err) {
      if (requestId !== rosterRequestIdRef.current) return;
      console.error('Error loading session attendance:', err);
      showToast?.({ message: 'Error loading attendance roster', type: 'error' });
    } finally {
      if (requestId === rosterRequestIdRef.current) {
        setLoadingRoster(false);
      }
    }
  }, [coursesSemester, semester, customSubject, subject, date, showToast]);

  // Load roster whenever date, semester, or subject changes
  useEffect(() => {
    if (activeTab === 'take') {
      loadSessionAttendance();
    }
  }, [activeTab, loadSessionAttendance]);

  const fetchSummary = useCallback(async () => {
    const requestId = ++summaryRequestIdRef.current;
    try {
      setLoadingSummary(true);
      const res = await axiosClient.get('/attendance/summary', {
        params: { semester: summarySemester },
      });
      if (requestId !== summaryRequestIdRef.current) return;
      if (res.data.success) {
        setSummaryData(res.data.data || []);
      }
    } catch (err) {
      if (requestId !== summaryRequestIdRef.current) return;
      console.error('Error fetching summary:', err);
    } finally {
      if (requestId === summaryRequestIdRef.current) {
        setLoadingSummary(false);
      }
    }
  }, [summarySemester]);

  const fetchSessionsHistory = useCallback(async () => {
    const requestId = ++historyRequestIdRef.current;
    try {
      const res = await axiosClient.get('/attendance/history', {
        params: { semester: summarySemester, limit: 100 },
      });
      if (requestId !== historyRequestIdRef.current) return;
      if (res.data.success) {
        const list = res.data.data || [];
        setSessionsHistory(list);
        setTotalSessionsCount(res.data.totalCount ?? list.length);
      }
    } catch (err) {
      if (requestId !== historyRequestIdRef.current) return;
      console.error('Error fetching history:', err);
    }
  }, [summarySemester]);

  // Load summary whenever switching to summary tab or changing summary filter
  useEffect(() => {
    if (activeTab === 'summary') {
      fetchSummary();
      fetchSessionsHistory();
    }
  }, [activeTab, fetchSummary, fetchSessionsHistory]);

  const setStatus = useCallback((studentId, status) => {
    setRecords((prev) => {
      if (prev[studentId] === status) return prev;
      return {
        ...prev,
        [studentId]: status,
      };
    });
  }, []);

  const markAll = (status) => {
    const updated = {};
    students.forEach((s) => {
      updated[s._id] = status;
    });
    setRecords(updated);
    showToast?.({
      message: `Marked all students as ${status}`,
      type: 'info',
    });
  };

  const invertAll = () => {
    const updated = {};
    students.forEach((s) => {
      updated[s._id] = records[s._id] === 'Present' ? 'Absent' : 'Present';
    });
    setRecords(updated);
    showToast?.({
      message: 'Inverted attendance status for all students',
      type: 'info',
    });
  };

  const handlePrintSheet = () => {
    window.print();
  };

  const handleSaveAttendance = async () => {
    if (!effectiveSubject.trim()) {
      showToast?.({ message: 'Please specify a course subject name', type: 'error' });
      return;
    }

    if (students.length === 0) {
      showToast?.({ message: 'No students found for this semester to record', type: 'error' });
      return;
    }

    try {
      setSaving(true);
      const payloadRecords = students.map((s) => ({
        studentId: s._id,
        rollNumber: s.rollNumber,
        name: s.name,
        status: records[s._id] === 'Present' ? 'Present' : 'Absent',
      }));

      const res = await axiosClient.post('/attendance', {
        date,
        subject: effectiveSubject,
        semester,
        records: payloadRecords,
      });

      if (res.data.success) {
        setIsSavedSession(true);
        showToast?.({
          message: `Attendance saved successfully for ${effectiveSubject} on ${date}!`,
          type: 'success',
        });
        fetchSessionsHistory();
      }
    } catch (err) {
      console.error('Error saving attendance:', err);
      showToast?.({
        message: err.response?.data?.message || 'Failed to save attendance',
        type: 'error',
      });
    } finally {
      setSaving(false);
    }
  };

  const confirmDeleteSession = async () => {
    if (!sessionToDelete) return;
    try {
      const deletedSession = sessionToDelete;
      const res = await axiosClient.delete(`/attendance/${deletedSession._id}`);
      if (res.data.success) {
        showToast?.({ message: 'Attendance record deleted successfully', type: 'info' });
        if (
          deletedSession.date === date &&
          deletedSession.semester === semester &&
          deletedSession.subject === effectiveSubject
        ) {
          setIsSavedSession(false);
        }
        setSessionToDelete(null);
        fetchSessionsHistory();
        fetchSummary();
      }
    } catch (err) {
      console.error('Failed to delete attendance record:', err);
      showToast?.({
        message: err.response?.data?.message || 'Failed to delete record',
        type: 'error',
      });
    }
  };

  // Calculations for current active roster - default is Absent
  const presentCount = useMemo(
    () => students.filter((s) => records[s._id] === 'Present').length,
    [students, records]
  );
  const absentCount = students.length - presentCount;
  const attendanceRate =
    students.length > 0 ? Math.round((presentCount / students.length) * 100) : 0;

  // Filtered Roster for Taking Attendance
  const filteredRosterStudents = useMemo(() => {
    const term = deferredRosterSearch.trim().toLowerCase();
    return students.filter((s) => {
      if (rosterFilter === 'present' && records[s._id] !== 'Present') return false;
      if (rosterFilter === 'absent' && records[s._id] === 'Present') return false;
      if (!term) return true;
      return (
        s.name.toLowerCase().includes(term) ||
        s.rollNumber.toLowerCase().includes(term) ||
        (s.registrationId && s.registrationId.toLowerCase().includes(term))
      );
    });
  }, [students, records, rosterFilter, deferredRosterSearch]);

  // Filtered Summary for search and category
  const filteredSummary = useMemo(() => {
    const term = deferredSummarySearch.trim().toLowerCase();
    return summaryData.filter((st) => {
      if (summaryCategory === 'eligible' && (st.percentage < 75 || st.totalClasses === 0)) return false;
      if (summaryCategory === 'warning' && (st.percentage < 60 || st.percentage >= 75 || st.totalClasses === 0)) return false;
      if (summaryCategory === 'defaulter' && (st.percentage >= 60 || st.totalClasses === 0)) return false;
      if (!term) return true;
      return (
        (st.name && st.name.toLowerCase().includes(term)) ||
        (st.rollNumber && st.rollNumber.toLowerCase().includes(term)) ||
        (st.department && st.department.toLowerCase().includes(term))
      );
    });
  }, [summaryData, summaryCategory, deferredSummarySearch]);

  // Filtered Sessions History for search
  const filteredSessionsHistory = useMemo(() => {
    const term = deferredHistorySearch.trim().toLowerCase();
    if (!term) return sessionsHistory;
    return sessionsHistory.filter((sess) => (
      (sess.subject && sess.subject.toLowerCase().includes(term)) ||
      (sess.date && sess.date.toLowerCase().includes(term)) ||
      (sess.semester && sess.semester.toLowerCase().includes(term))
    ));
  }, [sessionsHistory, deferredHistorySearch]);

  // KPI Analytics Metrics for the Summary Section
  const {
    summaryTotalStudents,
    summaryEligibleCount,
    summaryWarningCount,
    summaryDefaulterCount,
    summaryAveragePercentage,
  } = useMemo(() => {
    const total = summaryData.length;
    let eligible = 0;
    let warning = 0;
    let defaulter = 0;
    let pctSum = 0;

    for (const s of summaryData) {
      pctSum += s.percentage || 0;
      if (s.totalClasses > 0) {
        if (s.percentage >= 75) eligible += 1;
        else if (s.percentage >= 60) warning += 1;
        else defaulter += 1;
      }
    }

    return {
      summaryTotalStudents: total,
      summaryEligibleCount: eligible,
      summaryWarningCount: warning,
      summaryDefaulterCount: defaulter,
      summaryAveragePercentage: total > 0 ? Math.round(pctSum / total) : 0,
    };
  }, [summaryData]);
  const summaryTotalSessions = totalSessionsCount || sessionsHistory.length;

  const exportSummaryCSV = () => {
    if (filteredSummary.length === 0) {
      showToast?.({ message: 'No attendance summary data to export', type: 'error' });
      return;
    }
    const headers = [
      'Roll Number',
      'Student Name',
      'Semester',
      'Department',
      'Total Classes Held',
      'Classes Attended',
      'Classes Absent',
      'Attendance Rate (%)',
      'Status',
    ];
    const rows = filteredSummary.map((s) => [
      s.rollNumber,
      `"${(s.name || '').replace(/"/g, '""')}"`,
      s.semester || '',
      `"${(s.department || '').replace(/"/g, '""')}"`,
      s.totalClasses,
      s.attendedClasses,
      s.absentClasses,
      `${s.percentage}%`,
      s.category || (s.percentage >= 75 ? 'Eligible' : s.percentage >= 60 ? 'Warning' : 'Defaulter'),
    ]);
    const csvContent = [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const downloadUrl = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = downloadUrl;
    link.setAttribute(
      'download',
      `attendance_summary_${summarySemester.replace(/\s+/g, '_')}_${getLocalDateString()}.csv`
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.URL.revokeObjectURL(downloadUrl);
    showToast?.({ message: 'Attendance summary exported as CSV successfully!', type: 'success' });
  };

  return (
    <div className="space-y-6 animate-fade-in pb-12">
      {/* Modern Top Tab Navigator */}
      <div className="flex flex-wrap items-center justify-between gap-3 p-1.5 bg-white/90 backdrop-blur-md rounded-2xl border border-slate-200/80 shadow-xs">
        <div className="flex items-center gap-1.5">
          <button
            onClick={() => setActiveTab('take')}
            className={`flex items-center gap-2 py-2 px-4 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer ${
              activeTab === 'take'
                ? 'bg-slate-950 text-white shadow-sm'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/70'
            }`}
          >
            <ClipboardCheck className="w-4 h-4" />
            <span>Mark Class Attendance</span>
          </button>
          <button
            onClick={() => setActiveTab('summary')}
            className={`flex items-center gap-2 py-2 px-4 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer ${
              activeTab === 'summary'
                ? 'bg-slate-950 text-white shadow-sm'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/70'
            }`}
          >
            <BarChart3 className="w-4 h-4" />
            <span>Attendance History & Percentage Analytics</span>
          </button>
        </div>
        {setActiveView && (
          <button
            onClick={() => setActiveView('reports')}
            className="flex items-center gap-2 py-2 px-4 rounded-xl text-xs sm:text-sm font-bold bg-gradient-to-r from-blue-50 via-indigo-50 to-emerald-50 text-indigo-900 hover:from-blue-100 hover:to-emerald-100 border border-indigo-200/80 transition-all cursor-pointer shadow-xs ml-auto"
            title="Download Past Years Attendance in Excel, PDF & Modern Themes"
          >
            <Sparkles className="w-3.5 h-3.5 text-amber-500" />
            <FileSpreadsheet className="w-4 h-4 text-indigo-600" />
            <span>Download Report</span>
          </button>
        )}
      </div>

      {activeTab === 'take' ? (
        <div className="space-y-6">
          {/* Controls Bar */}
          <div className="bg-white rounded-3xl border border-slate-200/90 p-6 shadow-xs">
            <div className="flex items-center gap-2 mb-4">
              <span className="w-2 h-2 rounded-full bg-indigo-600 animate-pulse" />
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Session Configuration Parameters
              </h3>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {/* Date Picker */}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5">
                  Attendance Date
                </label>
                <div className="relative">
                  <input
                    type="date"
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-slate-50/80 border border-slate-200 rounded-xl text-sm font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-600 focus:bg-white transition-all"
                  />
                </div>
              </div>

              {/* Semester Selector */}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5">
                  Target Semester
                </label>
                <select
                  value={semester}
                  onChange={(e) => setSemester(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-slate-50/80 border border-slate-200 rounded-xl text-sm font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-600 focus:bg-white transition-all cursor-pointer"
                >
                  {SEMESTERS.map((sem) => (
                    <option key={sem} value={sem}>
                      {sem}
                    </option>
                  ))}
                </select>
              </div>

              {/* Subject Dropdown */}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5">
                  Subject / Course
                </label>
                <select
                  value={subject}
                  onChange={(e) => {
                    setSubject(e.target.value);
                    setCustomSubject('');
                  }}
                  className="w-full px-3.5 py-2.5 bg-slate-50/80 border border-slate-200 rounded-xl text-sm font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-600 focus:bg-white transition-all cursor-pointer"
                >
                  {availableSubjects.map((subj) => (
                    <option key={subj} value={subj}>
                      {subj}
                    </option>
                  ))}
                  <option value="Other">Other / Custom Course...</option>
                </select>
              </div>

              {/* Optional Custom Subject or Session Status Indicator */}
              <div>
                {subject === 'Other' ? (
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5">
                      Enter Custom Subject
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. Distributed Systems"
                      value={customSubject}
                      onChange={(e) => setCustomSubject(e.target.value)}
                      className="w-full px-3.5 py-2.5 bg-slate-50/80 border border-slate-200 rounded-xl text-sm font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-600 focus:bg-white transition-all"
                    />
                  </div>
                ) : (
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5">
                      Database Sync Status
                    </label>
                    <div className="flex items-center gap-2 px-3 py-2 rounded-xl border bg-slate-50/80 text-xs font-semibold">
                      {isSavedSession ? (
                        <>
                          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                          <div className="leading-tight">
                            <span className="text-emerald-700 font-bold block">Recorded Session Loaded</span>
                            <span className="text-[10px] text-slate-500 font-normal">Submitting updates this session (no duplicates)</span>
                          </div>
                        </>
                      ) : (
                        <>
                          <Clock className="w-4 h-4 text-amber-600 shrink-0" />
                          <div className="leading-tight">
                            <span className="text-amber-700 font-bold block">Unique Session</span>
                            <span className="text-[10px] text-slate-500 font-normal">One record per subject & date</span>
                          </div>
                        </>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Quick Action Toolbar & Live Stats */}
          <div className="bg-white rounded-3xl border border-slate-200/90 p-5 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
            {/* Left: Quick Batch Actions */}
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="text-xs font-bold text-slate-500 uppercase tracking-wider mr-1">
                Batch Actions:
              </span>
              <button
                type="button"
                onClick={() => markAll('Present')}
                className="px-3.5 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200/70 text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer shadow-xs active:scale-95"
              >
                <CheckCheck className="w-4 h-4" />
                <span>All Present</span>
              </button>
              <button
                type="button"
                onClick={() => markAll('Absent')}
                className="px-3.5 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200/70 text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer shadow-xs active:scale-95"
              >
                <XCircle className="w-4 h-4" />
                <span>All Absent</span>
              </button>
              <button
                type="button"
                onClick={invertAll}
                className="px-3.5 py-2 rounded-xl bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200 text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer shadow-xs active:scale-95"
                title="Flip Present to Absent and vice-versa"
              >
                <RefreshCw className="w-3.5 h-3.5 text-slate-500" />
                <span>Invert</span>
              </button>
              <button
                type="button"
                onClick={handlePrintSheet}
                className="px-3.5 py-2 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200/70 text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer shadow-xs active:scale-95"
                title="Print class attendance roll call sheet"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print Sheet</span>
              </button>
            </div>

            {/* Right: Live Counter Badges & Save Button */}
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-2">
                <span className="px-3 py-1.5 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold">
                  Total: {students.length}
                </span>
                <span className="px-3 py-1.5 rounded-xl bg-emerald-50 text-emerald-700 text-xs font-bold border border-emerald-100">
                  Present: {presentCount}
                </span>
                <span className="px-3 py-1.5 rounded-xl bg-rose-50 text-rose-700 text-xs font-bold border border-rose-100">
                  Absent: {absentCount}
                </span>
                <span className="px-3 py-1.5 rounded-xl bg-indigo-50 text-indigo-700 text-xs font-bold border border-indigo-100">
                  {attendanceRate}%
                </span>
              </div>

              <button
                type="button"
                onClick={handleSaveAttendance}
                disabled={saving || students.length === 0}
                className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-indigo-600 via-indigo-700 to-violet-700 hover:from-indigo-700 hover:to-violet-800 text-white font-bold text-xs sm:text-sm shadow-md shadow-indigo-500/20 transition-all flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer active:scale-98"
              >
                {saving ? (
                  <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                ) : (
                  <>
                    <Save className="w-4 h-4" />
                    <span>{isSavedSession ? 'Update Attendance' : 'Save Attendance'}</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Roster Table */}
          <div className="bg-white rounded-3xl border border-slate-200/90 overflow-hidden shadow-xs">
            <div className="px-6 py-5 border-b border-slate-100 flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div>
                <h3 className="font-bold text-slate-900 text-base">
                  Class Student Roster ({students.length} Students)
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Default status is Absent. Mark attending students as Present or use Batch Actions above.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                {/* Status Filter Pills */}
                <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl">
                  <button
                    type="button"
                    onClick={() => setRosterFilter('all')}
                    className={`px-2.5 py-1 text-xs font-bold rounded-lg transition-all cursor-pointer ${
                      rosterFilter === 'all'
                        ? 'bg-white text-indigo-700 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    All ({students.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setRosterFilter('present')}
                    className={`px-2.5 py-1 text-xs font-bold rounded-lg transition-all cursor-pointer ${
                      rosterFilter === 'present'
                        ? 'bg-emerald-600 text-white shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Present ({presentCount})
                  </button>
                  <button
                    type="button"
                    onClick={() => setRosterFilter('absent')}
                    className={`px-2.5 py-1 text-xs font-bold rounded-lg transition-all cursor-pointer ${
                      rosterFilter === 'absent'
                        ? 'bg-rose-600 text-white shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Absent ({absentCount})
                  </button>
                </div>

                <div className="relative">
                  <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    placeholder="Search roster..."
                    value={rosterSearch}
                    onChange={(e) => setRosterSearch(e.target.value)}
                    className="pl-8 pr-7 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 w-36 sm:w-44"
                  />
                  {rosterSearch && (
                    <button
                      type="button"
                      onClick={() => setRosterSearch('')}
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
                <span className="text-xs font-semibold px-3 py-1 rounded-full bg-slate-100 text-slate-700 shrink-0 border border-slate-200/60">
                  {semester}
                </span>
              </div>
            </div>

            {loadingRoster ? (
              <div className="py-20 text-center">
                <div className="w-8 h-8 border-3 border-indigo-600 border-t-transparent rounded-full animate-spin mx-auto mb-2" />
                <p className="text-xs font-semibold text-slate-500">Loading students...</p>
              </div>
            ) : students.length === 0 ? (
              <div className="py-20 text-center">
                <Users className="w-12 h-12 text-slate-300 mx-auto mb-2" />
                <p className="text-sm font-semibold text-slate-700">No students found in {semester}</p>
                <p className="text-xs text-slate-500 mt-1">
                  Add students to this semester in the Student Register view to take attendance.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50/80 text-[11px] font-bold uppercase tracking-wider text-slate-500 border-b border-slate-100">
                      <th className="py-3.5 px-6">#</th>
                      <th className="py-3.5 px-6">Roll Number</th>
                      <th className="py-3.5 px-6">Student Name</th>
                      <th className="py-3.5 px-6">Department</th>
                      <th className="py-3.5 px-6 text-center">Current Status</th>
                      <th className="py-3.5 px-6 text-right">Quick Toggle Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {filteredRosterStudents.map((student, index) => (
                      <AttendanceRosterRow
                        key={student._id}
                        student={student}
                        index={index}
                        isPresent={records[student._id] === 'Present'}
                        onSetStatus={setStatus}
                      />
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      ) : (
        /* Secondary Tab: Attendance History & Percentage Analytics */
        <div className="space-y-6 animate-fade-in">
          {/* Executive KPI Metrics Ribbon */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3.5">
            {/* 1. Overall Avg */}
            <div className="bg-gradient-to-br from-indigo-900 via-slate-900 to-indigo-950 text-white rounded-2xl p-4 shadow-sm border border-indigo-900/40 relative overflow-hidden flex flex-col justify-between">
              <div className="flex items-center justify-between text-indigo-200 text-xs font-semibold">
                <span>Inst. Average</span>
                <TrendingUp className="w-4 h-4 text-emerald-400" />
              </div>
              <div className="mt-2">
                <div className="text-2xl font-black tracking-tight text-white">
                  {summaryAveragePercentage}%
                </div>
                <div className="text-[10px] text-indigo-200/80 mt-0.5">Across all courses</div>
              </div>
              <div className="absolute -bottom-4 -right-4 w-16 h-16 bg-indigo-500/10 rounded-full blur-xl pointer-events-none" />
            </div>

            {/* 2. Total Evaluated */}
            <div className="bg-white rounded-2xl p-4 border border-slate-200/90 shadow-2xs flex flex-col justify-between">
              <div className="flex items-center justify-between text-slate-500 text-xs font-semibold">
                <span>Students</span>
                <Users className="w-4 h-4 text-slate-400" />
              </div>
              <div className="mt-2">
                <div className="text-2xl font-black text-slate-900">{summaryTotalStudents}</div>
                <div className="text-[10px] text-slate-400 mt-0.5">In chosen semester</div>
              </div>
            </div>

            {/* 3. Eligible */}
            <div className="bg-emerald-50/60 rounded-2xl p-4 border border-emerald-200/80 shadow-2xs flex flex-col justify-between">
              <div className="flex items-center justify-between text-emerald-800 text-xs font-semibold">
                <span>Eligible (≥75%)</span>
                <ShieldCheck className="w-4 h-4 text-emerald-600" />
              </div>
              <div className="mt-2">
                <div className="text-2xl font-black text-emerald-700">{summaryEligibleCount}</div>
                <div className="text-[10px] text-emerald-600 font-medium mt-0.5">
                  {summaryTotalStudents > 0 ? Math.round((summaryEligibleCount / summaryTotalStudents) * 100) : 0}% of students
                </div>
              </div>
            </div>

            {/* 4. Warning */}
            <div className="bg-amber-50/60 rounded-2xl p-4 border border-amber-200/80 shadow-2xs flex flex-col justify-between">
              <div className="flex items-center justify-between text-amber-800 text-xs font-semibold">
                <span>Warning (60-74%)</span>
                <AlertTriangle className="w-4 h-4 text-amber-600" />
              </div>
              <div className="mt-2">
                <div className="text-2xl font-black text-amber-700">{summaryWarningCount}</div>
                <div className="text-[10px] text-amber-600 font-medium mt-0.5">Need attention</div>
              </div>
            </div>

            {/* 5. Defaulters */}
            <div className="bg-rose-50/60 rounded-2xl p-4 border border-rose-200/80 shadow-2xs flex flex-col justify-between">
              <div className="flex items-center justify-between text-rose-800 text-xs font-semibold">
                <span>Defaulters (&lt;60%)</span>
                <XCircle className="w-4 h-4 text-rose-600" />
              </div>
              <div className="mt-2">
                <div className="text-2xl font-black text-rose-700">{summaryDefaulterCount}</div>
                <div className="text-[10px] text-rose-600 font-medium mt-0.5">Debarment risk</div>
              </div>
            </div>

            {/* 6. Sessions Logged */}
            <div className="bg-white rounded-2xl p-4 border border-slate-200/90 shadow-2xs flex flex-col justify-between">
              <div className="flex items-center justify-between text-slate-500 text-xs font-semibold">
                <span>Sessions</span>
                <Calendar className="w-4 h-4 text-indigo-500" />
              </div>
              <div className="mt-2">
                <div className="text-2xl font-black text-slate-900">{summaryTotalSessions}</div>
                <div className="text-[10px] text-slate-400 mt-0.5">Lectures recorded</div>
              </div>
            </div>
          </div>

          {/* Primary Controls & Section Filter Bar */}
          <div className="bg-white rounded-3xl border border-slate-200/90 p-5 shadow-xs space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              {/* Left: View Mode Switcher */}
              <div className="inline-flex rounded-2xl p-1 bg-slate-100/90 border border-slate-200/70 self-start">
                <button
                  type="button"
                  onClick={() => setAnalyticsSubView('both')}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                    analyticsSubView === 'both'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  All Insights
                </button>
                <button
                  type="button"
                  onClick={() => setAnalyticsSubView('students')}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                    analyticsSubView === 'students'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Student Compliance Matrix ({filteredSummary.length})
                </button>
                <button
                  type="button"
                  onClick={() => setAnalyticsSubView('sessions')}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                    analyticsSubView === 'sessions'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Sessions History ({filteredSessionsHistory.length})
                </button>
              </div>

              {/* Right: Quick Actions */}
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    fetchSummary();
                    fetchSessionsHistory();
                    showToast?.({ message: 'Analytics and session records refreshed', type: 'info' });
                  }}
                  className="p-2 text-slate-600 hover:text-indigo-600 hover:bg-indigo-50 border border-slate-200 rounded-xl transition-all cursor-pointer"
                  title="Refresh Data"
                >
                  <RefreshCw className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={exportSummaryCSV}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-950 hover:bg-slate-800 text-white text-xs font-bold transition-all shadow-xs cursor-pointer active:scale-95"
                  title="Export this summary as CSV"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Export CSV</span>
                </button>
              </div>
            </div>

            {/* Secondary Filter Line */}
            <div className="pt-3 border-t border-slate-100 flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-3">
                {/* Semester Selector */}
                <div className="flex items-center gap-2">
                  <Filter className="w-3.5 h-3.5 text-slate-400" />
                  <span className="text-xs font-bold text-slate-600">Semester:</span>
                  <select
                    value={summarySemester}
                    onChange={(e) => setSummarySemester(e.target.value)}
                    className="px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 cursor-pointer"
                  >
                    <option value="All">All Semesters</option>
                    {SEMESTERS.map((sem) => (
                      <option key={sem} value={sem}>
                        {sem}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Category Pill Filters */}
                <div className="flex items-center gap-1.5 bg-slate-50 p-1 rounded-xl border border-slate-200/80">
                  <button
                    type="button"
                    onClick={() => setSummaryCategory('all')}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
                      summaryCategory === 'all'
                        ? 'bg-indigo-600 text-white shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    All
                  </button>
                  <button
                    type="button"
                    onClick={() => setSummaryCategory('eligible')}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
                      summaryCategory === 'eligible'
                        ? 'bg-emerald-600 text-white shadow-2xs'
                        : 'text-emerald-700 hover:bg-emerald-50'
                    }`}
                  >
                    ≥ 75% Eligible
                  </button>
                  <button
                    type="button"
                    onClick={() => setSummaryCategory('warning')}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
                      summaryCategory === 'warning'
                        ? 'bg-amber-600 text-white shadow-2xs'
                        : 'text-amber-700 hover:bg-amber-50'
                    }`}
                  >
                    60-74% Warning
                  </button>
                  <button
                    type="button"
                    onClick={() => setSummaryCategory('defaulter')}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
                      summaryCategory === 'defaulter'
                        ? 'bg-rose-600 text-white shadow-2xs'
                        : 'text-rose-700 hover:bg-rose-50'
                    }`}
                  >
                    &lt; 60% Defaulter
                  </button>
                </div>
              </div>

              {/* Search Bar with Clear Icon */}
              <div className="relative w-full md:w-64">
                <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  placeholder="Search student or roll #..."
                  value={summarySearch}
                  onChange={(e) => setSummarySearch(e.target.value)}
                  className="w-full pl-9 pr-8 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:bg-white"
                />
                {summarySearch && (
                  <button
                    type="button"
                    onClick={() => setSummarySearch('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Section 1: Cumulative Student Attendance Compliance Table */}
          {(analyticsSubView === 'both' || analyticsSubView === 'students') && (
            <div className="bg-white rounded-3xl border border-slate-200/90 overflow-hidden shadow-xs">
              <div className="px-6 py-4.5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-gradient-to-r from-slate-50/50 via-white to-indigo-50/30">
                <div>
                  <h3 className="font-extrabold text-slate-900 text-sm sm:text-base flex items-center gap-2">
                    <BarChart3 className="w-4 h-4 text-indigo-600" />
                    <span>Cumulative Student Attendance Compliance</span>
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Continuous cumulative attendance across all recorded lectures and sessions
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-indigo-700 bg-indigo-50 px-3 py-1 rounded-full border border-indigo-100">
                    {filteredSummary.length} of {summaryTotalStudents} Students Showing
                  </span>
                </div>
              </div>

              {loadingSummary ? (
                <div className="py-20 text-center">
                  <div className="w-8 h-8 border-3 border-indigo-600 border-t-transparent rounded-full animate-spin mx-auto mb-2" />
                  <p className="text-xs font-semibold text-slate-500">Calculating attendance summary...</p>
                </div>
              ) : filteredSummary.length === 0 ? (
                <div className="py-20 text-center">
                  <BarChart3 className="w-12 h-12 text-slate-300 mx-auto mb-2" />
                  <p className="text-sm font-semibold text-slate-700">No attendance data found</p>
                  <p className="text-xs text-slate-500 mt-1">Take class attendance to populate statistics.</p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-50/80 text-[11px] font-bold uppercase tracking-wider text-slate-500 border-b border-slate-100">
                        <th className="py-3.5 px-6 w-14">#</th>
                        <th className="py-3.5 px-6">Roll Number</th>
                        <th className="py-3.5 px-6">Student Name</th>
                        <th className="py-3.5 px-6">Department & Semester</th>
                        <th className="py-3.5 px-6 text-center">Attended / Total</th>
                        <th className="py-3.5 px-6">Attendance Rate (%)</th>
                        <th className="py-3.5 px-6 text-right">Academic Standing</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-sm">
                      {filteredSummary.map((item, index) => {
                        let colorClass = 'bg-emerald-500';
                        let badgeBg = 'bg-emerald-50 text-emerald-800 border-emerald-200';
                        let dotColor = 'bg-emerald-500';
                        let statusText = 'Eligible (Good)';

                        if (item.totalClasses === 0) {
                          colorClass = 'bg-slate-300';
                          badgeBg = 'bg-slate-50 text-slate-600 border-slate-200';
                          dotColor = 'bg-slate-400';
                          statusText = 'No Classes Yet';
                        } else if (item.percentage < 60) {
                          colorClass = 'bg-rose-500';
                          badgeBg = 'bg-rose-50 text-rose-800 border-rose-200';
                          dotColor = 'bg-rose-500';
                          statusText = 'Ineligible (Defaulter)';
                        } else if (item.percentage < 75) {
                          colorClass = 'bg-amber-500';
                          badgeBg = 'bg-amber-50 text-amber-800 border-amber-200';
                          dotColor = 'bg-amber-500';
                          statusText = 'Warning Zone';
                        }

                        const initial = item.name ? item.name.charAt(0).toUpperCase() : '?';

                        return (
                          <tr key={item._id} className="hover:bg-indigo-50/20 transition-colors">
                            <td className="py-3.5 px-6 text-xs text-slate-400 font-semibold">
                              {index + 1}
                            </td>
                            <td className="py-3.5 px-6 font-mono font-bold text-xs text-slate-900">
                              {item.rollNumber}
                            </td>
                            <td className="py-3.5 px-6">
                              <div className="flex items-center gap-2.5">
                                <div className="w-7 h-7 rounded-lg bg-indigo-50 border border-indigo-100 text-indigo-700 font-bold text-xs flex items-center justify-center shrink-0">
                                  {initial}
                                </div>
                                <div className="font-bold text-slate-900">{item.name}</div>
                              </div>
                            </td>
                            <td className="py-3.5 px-6 text-xs text-slate-600">
                              <div className="font-medium text-slate-800">{item.department || 'Computer Science'}</div>
                              <div className="text-[11px] text-slate-400 mt-0.5">{item.semester}</div>
                            </td>
                            <td className="py-3.5 px-6 text-center">
                              <span className="font-mono text-xs font-bold text-slate-800 px-2.5 py-1 rounded-lg bg-slate-100 border border-slate-200/60">
                                {item.attendedClasses} / {item.totalClasses}
                              </span>
                            </td>
                            <td className="py-3.5 px-6">
                              <div className="w-full max-w-[170px]">
                                <div className="flex items-center justify-between text-xs font-bold mb-1">
                                  <span className="text-slate-900 font-mono">{item.percentage}%</span>
                                  <span className="text-[10px] text-slate-400 font-medium">
                                    {item.totalClasses - item.attendedClasses} missed
                                  </span>
                                </div>
                                <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden">
                                  <div
                                    className={`h-full rounded-full transition-all duration-500 ${colorClass}`}
                                    style={{ width: `${Math.min(item.percentage, 100)}%` }}
                                  />
                                </div>
                              </div>
                            </td>
                            <td className="py-3.5 px-6 text-right">
                              <span
                                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border ${badgeBg}`}
                              >
                                <span className={`w-1.5 h-1.5 rounded-full ${dotColor}`} />
                                <span>{statusText}</span>
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* Section 2: Recorded Lecture Sessions Log */}
          {(analyticsSubView === 'both' || analyticsSubView === 'sessions') && (
            <div className="bg-white rounded-3xl border border-slate-200/90 p-6 sm:p-7 shadow-xs">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
                <div>
                  <h3 className="font-extrabold text-slate-900 text-sm sm:text-base flex items-center gap-2">
                    <Calendar className="w-4 h-4 text-indigo-600" />
                    <span>Recent Attendance Sessions History</span>
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Chronological lecture sessions log. Click "Load Session" to view or modify records.
                  </p>
                </div>
                <div className="relative w-full sm:w-64">
                  <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    placeholder="Filter sessions by subject or date..."
                    value={historySearch}
                    onChange={(e) => setHistorySearch(e.target.value)}
                    className="w-full pl-9 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                  />
                </div>
              </div>

              {filteredSessionsHistory.length === 0 ? (
                <div className="py-12 text-center bg-slate-50/50 rounded-2xl border border-dashed border-slate-200">
                  <Calendar className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                  <p className="text-xs font-semibold text-slate-500">No matching past sessions found.</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {filteredSessionsHistory.map((sess) => {
                    const present = sess.records.filter((r) => r.status === 'Present').length;
                    const total = sess.records.length;
                    const rate = total > 0 ? Math.round((present / total) * 100) : 0;
                    const absent = total - present;

                    return (
                      <div
                        key={sess._id}
                        className="p-5 rounded-2xl border border-slate-200/90 bg-gradient-to-b from-white to-slate-50/40 hover:to-indigo-50/20 hover:shadow-md transition-all flex flex-col justify-between group"
                      >
                        <div>
                          <div className="flex items-center justify-between mb-2.5">
                            <span className="inline-flex items-center gap-1.5 font-mono text-xs font-bold text-indigo-700 bg-indigo-50 px-2.5 py-1 rounded-lg border border-indigo-100/80">
                              <Calendar className="w-3 h-3 text-indigo-500" />
                              <span>{sess.date}</span>
                            </span>
                            <span className="text-[11px] font-bold text-slate-700 bg-slate-100 px-2 py-0.5 rounded-md border border-slate-200/60">
                              {sess.semester}
                            </span>
                          </div>

                          <h4 className="text-sm font-bold text-slate-900 line-clamp-1 group-hover:text-indigo-600 transition-colors">
                            {sess.subject}
                          </h4>

                          {/* Mini Progress Bar */}
                          <div className="mt-3">
                            <div className="flex items-center justify-between text-xs font-bold mb-1">
                              <span className="text-slate-600">Turnout Rate</span>
                              <span className="text-indigo-700 font-mono">{rate}%</span>
                            </div>
                            <div className="w-full h-1.5 rounded-full bg-slate-100 overflow-hidden">
                              <div
                                className={`h-full rounded-full ${
                                  rate >= 75 ? 'bg-emerald-500' : rate >= 60 ? 'bg-amber-500' : 'bg-rose-500'
                                }`}
                                style={{ width: `${rate}%` }}
                              />
                            </div>
                          </div>

                          <div className="flex items-center justify-between text-[11px] text-slate-500 mt-3 pt-2 border-t border-slate-100">
                            <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                              <span>Present: {present}</span>
                            </span>
                            <span className="inline-flex items-center gap-1 text-rose-700 font-semibold">
                              <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
                              <span>Absent: {absent}</span>
                            </span>
                            <span className="text-slate-400">Total: {total}</span>
                          </div>
                        </div>

                        <div className="mt-4 pt-3 border-t border-slate-200/60 flex items-center justify-between">
                          <button
                            type="button"
                            onClick={() => openSessionDetails(sess)}
                            className="text-xs font-bold text-indigo-700 hover:text-indigo-900 bg-indigo-50/90 hover:bg-indigo-100 border border-indigo-200/80 px-3.5 py-1.5 rounded-xl flex items-center gap-1.5 cursor-pointer shadow-2xs transition-all active:scale-95"
                            title="Open session details & edit attendance records"
                          >
                            <Eye className="w-3.5 h-3.5 text-indigo-600" />
                            <span>Load Session</span>
                          </button>
                          <button
                            onClick={() => setSessionToDelete(sess)}
                            className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg hover:bg-rose-50 transition-colors cursor-pointer"
                            title="Delete Session"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Delete Attendance Session Modal */}
      <ConfirmModal
        isOpen={Boolean(sessionToDelete)}
        title="Delete Attendance Session?"
        message={`Are you sure you want to delete the attendance record for "${sessionToDelete?.subject}" on ${sessionToDelete?.date}? All marked student records for this lecture will be permanently removed.`}
        onConfirm={confirmDeleteSession}
        onCancel={() => setSessionToDelete(null)}
        confirmText="Delete Session"
        isDanger={true}
      />

      {/* Session Details & Interactive Attendance Editor Modal */}
      {sessionDetailsModal && (() => {
        const modalTotal = (sessionDetailsModal.records || []).length;
        const modalPresentCount = (sessionDetailsModal.records || []).filter(
          (r) => modalRecords[getRecordStudentId(r)] === 'Present'
        ).length;
        const modalAbsentCount = modalTotal - modalPresentCount;
        const modalRate = modalTotal > 0 ? Math.round((modalPresentCount / modalTotal) * 100) : 0;

        const filteredModalStudents = (sessionDetailsModal.records || []).filter((r) => {
          if (!deferredModalSearch.trim()) return true;
          const term = deferredModalSearch.toLowerCase();
          return (
            (r.name && r.name.toLowerCase().includes(term)) ||
            (r.rollNumber && r.rollNumber.toLowerCase().includes(term))
          );
        });

        const markAllModal = (status) => {
          const updated = {};
          (sessionDetailsModal.records || []).forEach((r) => {
            const sId = getRecordStudentId(r);
            if (sId) updated[sId] = status;
          });
          setModalRecords(updated);
        };

        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-slate-950/70 backdrop-blur-md animate-fade-in overflow-y-auto">
            <div className="relative w-full max-w-3xl bg-white rounded-3xl shadow-2xl border border-slate-200/90 flex flex-col max-h-[92vh] overflow-hidden my-auto">
              {/* Modal Header */}
              <div className="px-6 sm:px-8 py-5 border-b border-slate-100 bg-white/95 backdrop-blur-md flex items-center justify-between shrink-0">
                <div className="flex items-center gap-3.5">
                  <div className="w-11 h-11 rounded-2xl bg-gradient-to-tr from-indigo-600 to-violet-600 text-white flex items-center justify-center shadow-md shadow-indigo-500/20 shrink-0">
                    <ClipboardCheck className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2 mb-0.5">
                      <span className="font-mono text-xs font-bold text-indigo-700 bg-indigo-50 border border-indigo-100 px-2.5 py-0.5 rounded-md">
                        {sessionDetailsModal.date}
                      </span>
                      <span className="text-[11px] font-bold text-slate-600 bg-slate-100 border border-slate-200/80 px-2.5 py-0.5 rounded-md">
                        {sessionDetailsModal.semester}
                      </span>
                    </div>
                    <h3 className="text-lg sm:text-xl font-extrabold text-slate-900 tracking-tight leading-snug">
                      {sessionDetailsModal.subject}
                    </h3>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setSessionDetailsModal(null)}
                  className="p-2 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-xl transition-all cursor-pointer"
                  aria-label="Close session details"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Live Status Indicators Bar */}
              <div className="px-6 sm:px-8 py-3.5 bg-slate-50/80 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3 shrink-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-3 py-1 rounded-xl bg-white border border-slate-200 text-slate-700 text-xs font-bold shadow-2xs">
                    Enrolled: {modalTotal}
                  </span>
                  <span className="px-3 py-1 rounded-xl bg-emerald-50 text-emerald-800 text-xs font-bold border border-emerald-200 shadow-2xs">
                    Present: {modalPresentCount}
                  </span>
                  <span className="px-3 py-1 rounded-xl bg-rose-50 text-rose-800 text-xs font-bold border border-rose-200 shadow-2xs">
                    Absent: {modalAbsentCount}
                  </span>
                  <span className="px-3 py-1 rounded-xl bg-indigo-50 text-indigo-700 text-xs font-bold border border-indigo-200 shadow-2xs">
                    Compliance: {modalRate}%
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider hidden sm:inline">
                    Batch:
                  </span>
                  <button
                    type="button"
                    onClick={() => markAllModal('Present')}
                    className="px-3 py-1 rounded-lg bg-emerald-100/70 hover:bg-emerald-100 text-emerald-800 text-xs font-bold border border-emerald-200 transition-all cursor-pointer active:scale-95"
                  >
                    All Present
                  </button>
                  <button
                    type="button"
                    onClick={() => markAllModal('Absent')}
                    className="px-3 py-1 rounded-lg bg-rose-100/70 hover:bg-rose-100 text-rose-800 text-xs font-bold border border-rose-200 transition-all cursor-pointer active:scale-95"
                  >
                    All Absent
                  </button>
                </div>
              </div>

              {/* Search Bar */}
              <div className="px-6 sm:px-8 pt-4 pb-2 shrink-0">
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    placeholder="Search student by name or roll number..."
                    value={modalSearch}
                    onChange={(e) => setModalSearch(e.target.value)}
                    className="w-full pl-9 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-600 focus:bg-white transition-all"
                  />
                </div>
              </div>

              {/* Students Attendance List Body */}
              <div className="flex-1 overflow-y-auto px-6 sm:px-8 py-3">
                <div className="border border-slate-200/90 rounded-2xl overflow-hidden shadow-2xs">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500 border-b border-slate-200">
                        <th className="py-2.5 px-4">#</th>
                        <th className="py-2.5 px-4">Roll Number</th>
                        <th className="py-2.5 px-4">Student Name</th>
                        <th className="py-2.5 px-4 text-center">Status</th>
                        <th className="py-2.5 px-4 text-right">Attendance Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-xs">
                      {filteredModalStudents.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="py-8 text-center text-slate-400 font-medium">
                            No students match your search filter.
                          </td>
                        </tr>
                      ) : (
                        filteredModalStudents.map((r, idx) => {
                          const sId = String(r.studentId?._id || r.studentId || '');
                          const isPresent = modalRecords[sId] === 'Present';
                          return (
                            <tr
                              key={sId || idx}
                              className={`hover:bg-slate-50/70 transition-colors ${
                                !isPresent ? 'bg-rose-50/20' : ''
                              }`}
                            >
                              <td className="py-3 px-4 text-slate-400 font-medium">{idx + 1}</td>
                              <td className="py-3 px-4 font-mono font-bold text-slate-800">
                                {r.rollNumber}
                              </td>
                              <td className="py-3 px-4 font-semibold text-slate-800">{r.name}</td>
                              <td className="py-3 px-4 text-center">
                                <span
                                  className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                                    isPresent
                                      ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                                      : 'bg-rose-50 text-rose-800 border border-rose-200'
                                  }`}
                                >
                                  <span
                                    className={`w-1.5 h-1.5 rounded-full ${
                                      isPresent ? 'bg-emerald-500' : 'bg-rose-500'
                                    }`}
                                  />
                                  <span>{isPresent ? 'Present' : 'Absent'}</span>
                                </span>
                              </td>
                              <td className="py-3 px-4 text-right">
                                <div className="inline-flex rounded-lg p-0.5 bg-slate-100 border border-slate-200">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setModalRecords((prev) => ({
                                        ...prev,
                                        [sId]: 'Present',
                                      }))
                                    }
                                    className={`px-2.5 py-1 text-[11px] font-bold rounded-md transition-all cursor-pointer ${
                                      isPresent
                                        ? 'bg-emerald-600 text-white shadow-2xs'
                                        : 'text-slate-600 hover:text-emerald-700'
                                    }`}
                                  >
                                    Present
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setModalRecords((prev) => ({
                                        ...prev,
                                        [sId]: 'Absent',
                                      }))
                                    }
                                    className={`px-2.5 py-1 text-[11px] font-bold rounded-md transition-all cursor-pointer ${
                                      !isPresent
                                        ? 'bg-rose-600 text-white shadow-2xs'
                                        : 'text-slate-600 hover:text-rose-700'
                                    }`}
                                  >
                                    Absent
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Modal Sticky Footer */}
              <div className="px-6 sm:px-8 py-4 border-t border-slate-100 bg-slate-50/90 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    const targetSem = sessionDetailsModal.semester || 'Semester 1';
                    const targetSubj = sessionDetailsModal.subject || '';
                    pendingTargetSessionRef.current = {
                      semester: targetSem,
                      subject: targetSubj,
                    };
                    setDate(sessionDetailsModal.date);
                    setSemester(targetSem);
                    if (coursesSemester === targetSem && targetSubj) {
                      applySubjectSelection(targetSubj, availableSubjects);
                      pendingTargetSessionRef.current = null;
                    }
                    setActiveTab('take');
                    setSessionDetailsModal(null);
                  }}
                  className="text-xs font-bold text-indigo-700 hover:text-indigo-900 flex items-center gap-1.5 self-start sm:self-auto cursor-pointer"
                >
                  <span>Open in Full Attendance Workspace</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>

                <div className="flex items-center gap-2.5 justify-end">
                  <button
                    type="button"
                    onClick={() => setSessionDetailsModal(null)}
                    className="px-4 py-2 text-xs font-bold text-slate-700 bg-white hover:bg-slate-100 border border-slate-200 rounded-xl transition-all cursor-pointer shadow-xs active:scale-95"
                  >
                    Close
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveModalSession}
                    disabled={modalSaving}
                    className="px-5 py-2 text-xs sm:text-sm font-bold text-white bg-gradient-to-r from-emerald-600 to-teal-700 hover:from-emerald-700 hover:to-teal-800 rounded-xl shadow-md shadow-emerald-500/20 transition-all cursor-pointer disabled:opacity-50 active:scale-98 flex items-center gap-2"
                  >
                    {modalSaving ? (
                      <>
                        <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                        <span>Updating...</span>
                      </>
                    ) : (
                      <>
                        <Save className="w-4 h-4" />
                        <span>Save Changes in Database</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
};

export default AttendanceView;
