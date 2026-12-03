import React, { useState, useEffect, useCallback } from 'react';
import {
  Users,
  UserPlus,
  Search,
  Filter,
  Trash2,
  Edit2,
  X,
  AlertCircle,
  ShieldCheck,
  Calendar,
  GraduationCap,
  Phone,
  Eye,
  Download,
  Printer,
  Contact,
  BadgeCheck,
  QrCode,
  HeartPulse,
  EyeOff,
  Copy,
  Check,
  RefreshCw,
  Sparkles,
  ChevronRight,
  ChevronLeft,
  KeyRound,
  Mail,
} from 'lucide-react';
import axiosClient from '../api/axiosClient';
import ConfirmModal from '../components/ConfirmModal';
import SnitLogo from '../components/SnitLogo';
import { printElementById } from '../utils/printUtils';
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

const DEPARTMENTS = [
  'Computer Science & Engineering',
  'Information Technology',
  'Electronics & Communication',
  'Mechanical Engineering',
  'Electrical Engineering',
  'Civil Engineering',
];

export const StudentsView = ({ showToast, initialAction, onActionHandled }) => {
  const [students, setStudents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [selectedSemester, setSelectedSemester] = useState('All');
  const [selectedDepartment, setSelectedDepartment] = useState('All');

  // Full Profile Modal State
  const [viewingStudent, setViewingStudent] = useState(null);
  const [idCardStudent, setIdCardStudent] = useState(null);

  const exportCSV = () => {
    if (students.length === 0) {
      showToast?.({ message: 'No students to export', type: 'error' });
      return;
    }
    const headers = [
      'Roll Number',
      'Registration ID',
      'Name',
      'Date of Birth',
      'Department',
      'Semester',
      'Email',
      'Phone',
      'Guardian Name',
      'Guardian Phone',
      'Blood Group',
    ];
    const rows = students.map((s) => [
      s.rollNumber,
      s.registrationId || `STU-${s.rollNumber}`,
      `"${(s.name || '').replace(/"/g, '""')}"`,
      s.dob || '',
      `"${(s.department || '').replace(/"/g, '""')}"`,
      s.semester || '',
      s.email || '',
      s.phone || '',
      `"${(s.guardianName || '').replace(/"/g, '""')}"`,
      s.guardianPhone || '',
      s.bloodGroup || '',
    ]);
    const csvContent = [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const downloadUrl = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = downloadUrl;
    link.setAttribute(
      'download',
      `student_roster_${selectedSemester.replace(/\s+/g, '_')}_${getLocalDateString()}.csv`
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.URL.revokeObjectURL(downloadUrl);
    showToast?.({ message: 'Student roster exported as CSV successfully!', type: 'success' });
  };

  // Helper to compute default password: First Name + Birth Year
  const computeDefaultPassword = (fName, dobVal) => {
    const cleanFirst = (fName || '').trim().replace(/\s+/g, '');
    let birthYear = '';
    if (dobVal) {
      const match = String(dobVal).match(/\b(19\d{2}|20\d{2})\b/);
      if (match) birthYear = match[1];
    }
    if (cleanFirst && birthYear) {
      return `${cleanFirst}${birthYear}`;
    }
    if (cleanFirst) {
      return `${cleanFirst}2026`;
    }
    return '';
  };

  // Helper to format DOB as Day / Month / Year (DD/MM/YYYY)
  const formatDOB = (dobStr) => {
    if (!dobStr) return null;
    const parts = String(dobStr).split('-');
    if (parts.length === 3) {
      return `${parts[2]}/${parts[1]}/${parts[0]}`; // DD/MM/YYYY
    }
    return dobStr;
  };

  // Modal State for Add / Edit
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingStudent, setEditingStudent] = useState(null);
  const [formData, setFormData] = useState({
    firstName: '',
    lastName: '',
    name: '',
    dob: '', // YYYY-MM-DD
    rollNumber: '',
    department: 'Computer Science & Engineering',
    semester: 'Semester 1',
    email: '',
    password: '',
    phone: '',
    guardianName: '',
    guardianPhone: '',
    gender: '',
    bloodGroup: '',
    address: '',
  });
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Interactive Enrollment Stepper & Live Preview States
  const [enrollStep, setEnrollStep] = useState(1); // 1 | 2 | 3
  const [showAllSections, setShowAllSections] = useState(false);
  const [showFormPassword, setShowFormPassword] = useState(true);
  const [showMobilePreview, setShowMobilePreview] = useState(false);
  const [copiedField, setCopiedField] = useState(null);

  const handleCopyText = (label, text) => {
    if (!text) return;
    try {
      navigator.clipboard.writeText(text);
      setCopiedField(label);
      showToast?.({ message: `${label} copied to clipboard`, type: 'info' });
      setTimeout(() => setCopiedField(null), 1800);
    } catch {
      // Ignore if clipboard API is unavailable
    }
  };

  // Delete Modal State
  const [deleteTarget, setDeleteTarget] = useState(null);

  // Debounced search query
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search.trim());
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  const fetchStudents = useCallback(async () => {
    try {
      setLoading(true);
      let query = `?semester=${selectedSemester}&department=${selectedDepartment}`;
      if (debouncedSearch) {
        query += `&search=${encodeURIComponent(debouncedSearch)}`;
      }
      const res = await axiosClient.get(`/students${query}`);
      if (res.data.success) {
        setStudents(res.data.data || []);
      }
    } catch (err) {
      console.error('Error fetching students:', err);
      showToast?.({ message: 'Failed to load students', type: 'error' });
    } finally {
      setLoading(false);
    }
  }, [selectedSemester, selectedDepartment, debouncedSearch, showToast]);

  useEffect(() => {
    fetchStudents();
  }, [fetchStudents]);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    setDebouncedSearch(search.trim());
  };

  const openAddModal = useCallback(() => {
    setEditingStudent(null);
    setFormData({
      firstName: '',
      lastName: '',
      name: '',
      dob: '',
      rollNumber: '',
      department: 'Computer Science & Engineering',
      semester: selectedSemester !== 'All' ? selectedSemester : 'Semester 1',
      email: '',
      password: '',
      phone: '',
      guardianName: '',
      guardianPhone: '',
      gender: '',
      bloodGroup: '',
      address: '',
    });
    setFormError('');
    setEnrollStep(1);
    setShowAllSections(false);
    setShowMobilePreview(false);
    setIsModalOpen(true);
  }, [selectedSemester]);

  useEffect(() => {
    if (initialAction === 'add') {
      openAddModal();
      onActionHandled?.();
    }
  }, [initialAction, openAddModal, onActionHandled]);

  const openEditModal = (student) => {
    setEditingStudent(student);
    const firstName = student.firstName || (student.name ? student.name.split(' ')[0] : '');
    const lastName = student.lastName || (student.name ? student.name.split(' ').slice(1).join(' ') : '');
    setFormData({
      firstName,
      lastName,
      name: student.name || `${firstName} ${lastName}`.trim(),
      dob: student.dob || '',
      rollNumber: student.rollNumber,
      department: student.department || 'Computer Science & Engineering',
      semester: student.semester || 'Semester 1',
      email: student.email || '',
      password: '', // Blank unless admin wants to reset it
      phone: student.phone || '',
      guardianName: student.guardianName || '',
      guardianPhone: student.guardianPhone || '',
      gender: student.gender || '',
      bloodGroup: student.bloodGroup || '',
      address: student.address || '',
    });
    setFormError('');
    setEnrollStep(1);
    setShowAllSections(false);
    setShowMobilePreview(false);
    setIsModalOpen(true);
  };

  const handleFirstNameChange = (val) => {
    const updated = { ...formData, firstName: val };
    updated.name = `${val} ${formData.lastName}`.trim();
    if (!editingStudent) {
      updated.password = computeDefaultPassword(val, formData.dob);
    }
    setFormData(updated);
  };

  const handleLastNameChange = (val) => {
    const updated = { ...formData, lastName: val };
    updated.name = `${formData.firstName} ${val}`.trim();
    setFormData(updated);
  };

  const handleDobChange = (val) => {
    const updated = { ...formData, dob: val };
    if (!editingStudent) {
      updated.password = computeDefaultPassword(formData.firstName, val);
    }
    setFormData(updated);
  };

  const handleRollNumberChange = (value) => {
    const uppercase = value.toUpperCase();
    const updated = { ...formData, rollNumber: uppercase };
    // Auto suggest email with @snitn.edu domain
    if (!editingStudent && (!formData.email || formData.email.endsWith('@student.edu') || formData.email.endsWith('@snitn.edu'))) {
      const clean = uppercase.toLowerCase().replace(/[^a-z0-9]/g, '');
      updated.email = clean ? `${clean}@snitn.edu` : '';
    }
    setFormData(updated);
  };

  const handleFormSubmit = async (e) => {
    e.preventDefault();
    setFormError('');

    if (!formData.firstName.trim() || !formData.rollNumber.trim()) {
      setEnrollStep(1);
      setShowMobilePreview(false);
      setFormError('First Name and Roll Number are required fields.');
      return;
    }

    if (!formData.dob) {
      setEnrollStep(1);
      setShowMobilePreview(false);
      setFormError('Date of Birth is required.');
      return;
    }

    if (!formData.email.trim()) {
      setEnrollStep(3);
      setShowMobilePreview(false);
      setFormError('Login Email is required.');
      return;
    }

    try {
      setSubmitting(true);
      const fullName = `${formData.firstName.trim()} ${formData.lastName.trim()}`.trim();
      const defaultPass = computeDefaultPassword(formData.firstName, formData.dob) || 'student123';
      const payload = {
        ...formData,
        name: fullName,
        password: editingStudent
          ? (formData.password.trim() || undefined)
          : (formData.password.trim() || defaultPass),
      };

      if (editingStudent) {
        // Update Student
        const res = await axiosClient.put(`/students/${editingStudent._id}`, payload);
        if (res.data.success) {
          showToast?.({ message: 'Student and login credentials updated', type: 'success' });
          setIsModalOpen(false);
          fetchStudents();
        }
      } else {
        // Create Student
        const res = await axiosClient.post('/students', payload);
        if (res.data.success) {
          showToast?.({
            message: `New student registered with portal email: ${res.data.data.email}`,
            type: 'success',
          });
          setIsModalOpen(false);
          fetchStudents();
        }
      }
    } catch (err) {
      console.error('Error saving student:', err);
      setFormError(err.response?.data?.message || 'Failed to save student.');
    } finally {
      setSubmitting(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      const res = await axiosClient.delete(`/students/${deleteTarget._id}`);
      if (res.data.success) {
        showToast?.({
          message: `Student ${deleteTarget.name} and portal account deleted`,
          type: 'info',
        });
        setDeleteTarget(null);
        fetchStudents();
      }
    } catch (err) {
      console.error('Error deleting student:', err);
      showToast?.({ message: 'Failed to delete student', type: 'error' });
    }
  };

  return (
    <div className="space-y-6 animate-fade-in pb-12 rounded-[2rem] bg-gradient-to-br from-slate-50 via-sky-50/50 to-indigo-50/60 p-3 sm:p-5 lg:p-6 border border-sky-100/80 shadow-xs">
      {/* Header Banner & Add Button */}
      <div className="relative overflow-hidden flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-gradient-to-br from-slate-950 via-sky-950 to-indigo-950 text-white rounded-3xl border border-sky-800/40 p-6 sm:p-7 shadow-xl">
        <div className="absolute -right-12 -top-12 w-56 h-56 bg-sky-500/20 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute left-1/3 -bottom-16 w-56 h-56 bg-indigo-500/20 rounded-full blur-3xl pointer-events-none" />

        <div className="relative z-10">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-sky-500/15 border border-sky-400/25 text-xs font-bold text-sky-300 mb-2.5 backdrop-blur-md">
            <Users className="w-3.5 h-3.5" />
            <span>Academic Registry • Profiles &amp; ID Cards</span>
          </div>
          <h2 className="text-xl sm:text-2xl font-extrabold text-white tracking-tight">
            Student Register
          </h2>
          <p className="text-xs text-slate-300 mt-1 max-w-xl">
            Register students, generate unique portal registration IDs, issue digital ID cards, and manage student login accounts
          </p>
        </div>

        <button
          onClick={openAddModal}
          className="relative z-10 px-5 py-3 rounded-2xl bg-gradient-to-r from-indigo-500 via-indigo-600 to-violet-600 hover:from-indigo-400 hover:to-violet-500 text-white font-bold text-xs sm:text-sm shadow-lg shadow-indigo-950/50 border border-white/15 transition-all flex items-center justify-center gap-2 cursor-pointer self-start sm:self-auto active:scale-98"
        >
          <UserPlus className="w-4 h-4" />
          <span>Enroll &amp; Issue Portal ID</span>
        </button>
      </div>

      {/* Filter and Search Bar */}
      <div className="bg-white/90 backdrop-blur-md rounded-3xl border border-sky-200/60 p-4 sm:p-5 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          {/* Semester Filter */}
          <div className="flex items-center gap-2">
            <Filter className="w-4 h-4 text-slate-400" />
            <select
              value={selectedSemester}
              onChange={(e) => setSelectedSemester(e.target.value)}
              className="px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 cursor-pointer"
            >
              <option value="All">All Semesters</option>
              {SEMESTERS.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>

          {/* Department Filter */}
          <div className="flex items-center gap-2">
            <select
              value={selectedDepartment}
              onChange={(e) => setSelectedDepartment(e.target.value)}
              className="px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 cursor-pointer"
            >
              <option value="All">All Departments</option>
              {DEPARTMENTS.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </div>

          {/* Export Roster CSV */}
          <button
            type="button"
            onClick={exportCSV}
            className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl transition-all flex items-center gap-1.5 cursor-pointer shadow-xs active:scale-95"
            title="Export filtered student roster as CSV spreadsheet"
          >
            <Download className="w-3.5 h-3.5 text-indigo-600" />
            <span>Export CSV</span>
          </button>
        </div>

        {/* Search Input */}
        <form onSubmit={handleSearchSubmit} className="relative w-full md:w-80">
          <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="Search name, roll, or email..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-14 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-200/50 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </form>
      </div>

      {/* Roster Table & Responsive Mobile Cards */}
      <div className="bg-white/95 backdrop-blur-md rounded-3xl border border-sky-200/60 overflow-hidden shadow-sm">
        <div className="px-5 sm:px-6 py-4 sm:py-5 border-b border-slate-100 bg-gradient-to-r from-slate-50/90 via-sky-50/40 to-indigo-50/40 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="font-bold text-slate-900 text-base">
              Enrolled Student Records ({students.length})
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Verified students, digital ID cards, and registered credentials
            </p>
          </div>
          <span className="self-start sm:self-auto text-xs font-semibold px-3 py-1 rounded-full bg-white text-slate-700 border border-slate-200/80 shadow-2xs">
            {selectedSemester} • {selectedDepartment}
          </span>
        </div>

        {loading ? (
          <div className="py-20 text-center">
            <div className="w-8 h-8 border-3 border-indigo-600 border-t-transparent rounded-full animate-spin mx-auto mb-2" />
            <p className="text-xs font-semibold text-slate-500">Loading students...</p>
          </div>
        ) : students.length === 0 ? (
          <div className="py-20 text-center">
            <Users className="w-12 h-12 text-slate-300 mx-auto mb-3" />
            <h4 className="text-sm font-bold text-slate-800">No students found</h4>
            <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
              There are no students matching your filter criteria. Click "Register New Student" to enroll one.
            </p>
            <button
              onClick={openAddModal}
              className="mt-4 px-4 py-2 bg-indigo-600 text-white rounded-xl text-xs font-bold hover:bg-indigo-700 transition-colors cursor-pointer"
            >
              Add First Student
            </button>
          </div>
        ) : (
          <>
            {/* Mobile Responsive Card List */}
            <div className="md:hidden divide-y divide-slate-100">
              {students.map((student) => {
                const initial = student.name ? student.name.charAt(0).toUpperCase() : '?';
                return (
                  <div
                    key={student._id}
                    onClick={() => setViewingStudent(student)}
                    className="p-4 hover:bg-sky-50/50 transition-colors cursor-pointer space-y-3"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-sky-500 to-indigo-600 text-white font-extrabold text-sm flex items-center justify-center shrink-0 shadow-xs">
                          {initial}
                        </div>
                        <div className="min-w-0">
                          <div className="font-bold text-slate-900 text-sm truncate">{student.name}</div>
                          <div className="text-xs text-slate-500 truncate">{student.email || 'No email assigned'}</div>
                        </div>
                      </div>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 shrink-0">
                        Active
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-[11px]">
                      <span className="px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 font-mono font-bold border border-indigo-100">
                        {student.rollNumber}
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-semibold">
                        {student.semester}
                      </span>
                      <span className="text-slate-500 truncate">{student.department}</span>
                    </div>

                    <div className="flex items-center justify-between pt-1" onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        onClick={() => setIdCardStudent(student)}
                        className="px-3 py-1.5 rounded-lg bg-sky-50 text-sky-700 border border-sky-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                      >
                        <Contact className="w-3.5 h-3.5" />
                        <span>ID Card</span>
                      </button>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setViewingStudent(student)}
                          className="p-2 text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg cursor-pointer"
                          title="View Profile"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditModal(student)}
                          className="p-2 text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg cursor-pointer"
                          title="Edit Student"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(student)}
                          className="p-2 text-slate-500 hover:text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer"
                          title="Delete Student"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50/80 text-[11px] font-bold uppercase tracking-wider text-slate-500 border-b border-slate-100">
                  <th className="py-3.5 px-6">Unique Reg ID / Roll #</th>
                  <th className="py-3.5 px-6">Student Name & Login Email</th>
                  <th className="py-3.5 px-6">Date of Birth</th>
                  <th className="py-3.5 px-6">Department</th>
                  <th className="py-3.5 px-6">Semester</th>
                  <th className="py-3.5 px-6 text-center">Portal Access</th>
                  <th className="py-3.5 px-6 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {students.map((student) => {
                  const initial = student.name ? student.name.charAt(0).toUpperCase() : '?';

                  return (
                    <tr
                      key={student._id}
                      onClick={() => setViewingStudent(student)}
                      className="hover:bg-indigo-50/50 transition-colors cursor-pointer group"
                      title="Click row to view full student profile"
                    >
                      <td className="py-3.5 px-6">
                        <div className="font-mono font-bold text-xs text-indigo-700 group-hover:text-indigo-900 transition-colors">
                          {student.rollNumber}
                        </div>
                        <div className="text-[10px] text-slate-400 font-mono">
                          {student.registrationId || `STU-${student.rollNumber}`}
                        </div>
                      </td>
                      <td className="py-3.5 px-6">
                        <div className="flex items-center gap-3">
                          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-50 to-violet-100 border border-indigo-200/60 text-indigo-700 font-bold text-xs flex items-center justify-center shrink-0 shadow-xs group-hover:scale-105 transition-transform">
                            {initial}
                          </div>
                          <div>
                            <div className="font-bold text-slate-800 group-hover:text-indigo-600 transition-colors">
                              {student.name}
                            </div>
                            <div className="text-xs text-slate-500 font-medium">
                              {student.email || 'No email assigned'}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="py-3.5 px-6">
                        {student.dob ? (
                          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                            <Calendar className="w-3.5 h-3.5 text-indigo-500" />
                            <span>{formatDOB(student.dob)}</span>
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400 font-medium">—</span>
                        )}
                      </td>
                      <td className="py-3.5 px-6 text-xs text-slate-600 font-medium">
                        {student.department}
                      </td>
                      <td className="py-3.5 px-6">
                        <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-slate-100 text-slate-700 border border-slate-200/50">
                          {student.semester}
                        </span>
                      </td>
                      <td className="py-3.5 px-6 text-center">
                        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                          <ShieldCheck className="w-3.5 h-3.5" />
                          <span>Student Portal Active</span>
                        </span>
                      </td>
                      <td className="py-3.5 px-6 text-right" onClick={(e) => e.stopPropagation()}>
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setIdCardStudent(student);
                            }}
                            className="p-2 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-xl transition-colors cursor-pointer"
                            title="Generate Student ID Card"
                          >
                            <Contact className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setViewingStudent(student);
                            }}
                            className="p-2 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-xl transition-colors cursor-pointer"
                            title="View Full Student Profile"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              openEditModal(student);
                            }}
                            className="p-2 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-xl transition-colors cursor-pointer"
                            title="Edit Student & Credentials"
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setDeleteTarget(student);
                            }}
                            className="p-2 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-xl transition-colors cursor-pointer"
                            title="Delete Student"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          </>
        )}
      </div>

      {/* Full Student Profile Details Modal */}
      {viewingStudent && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-slate-950/75 backdrop-blur-md animate-fade-in overflow-y-auto"
          onClick={() => setViewingStudent(null)}
        >
          <div
            className="relative w-full max-w-2xl bg-gradient-to-b from-slate-50 via-white to-sky-50/60 rounded-3xl shadow-2xl border border-sky-200/70 overflow-hidden flex flex-col max-h-[92vh] my-auto"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Profile Header Banner */}
            <div className="relative bg-gradient-to-br from-slate-950 via-sky-950 to-indigo-950 text-white p-6 sm:p-7 overflow-hidden shrink-0 border-b border-sky-500/20">
              <button
                onClick={() => setViewingStudent(null)}
                className="absolute top-4 right-4 z-20 p-2 text-slate-300 hover:text-white rounded-xl hover:bg-white/10 transition-colors cursor-pointer"
                aria-label="Close profile modal"
              >
                <X className="w-5 h-5" />
              </button>

              <div className="flex flex-col sm:flex-row sm:items-center gap-4 sm:gap-5 relative z-10">
                <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-gradient-to-tr from-sky-500 via-indigo-600 to-violet-600 text-white font-extrabold text-2xl sm:text-3xl flex items-center justify-center shadow-xl shadow-slate-950/60 border border-white/25 shrink-0">
                  {viewingStudent.name ? viewingStudent.name.charAt(0).toUpperCase() : '?'}
                </div>

                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2 mb-1">
                    <span className="font-mono text-xs font-bold text-sky-200 bg-sky-500/20 px-2.5 py-0.5 rounded-md border border-sky-400/30">
                      {viewingStudent.rollNumber}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCopyText('Registration ID', viewingStudent.registrationId || `STU-${viewingStudent.rollNumber}`)}
                      className="inline-flex items-center gap-1 font-mono text-[11px] text-slate-200 bg-white/10 hover:bg-white/20 px-2 py-0.5 rounded-md transition-colors cursor-pointer"
                      title="Copy Registration ID"
                    >
                      <span>{viewingStudent.registrationId || `STU-${viewingStudent.rollNumber}`}</span>
                      {copiedField === 'Registration ID' ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3 text-slate-300" />}
                    </button>
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-400 bg-emerald-500/15 border border-emerald-500/30 px-2.5 py-0.5 rounded-full">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                      <span>Active Student</span>
                    </span>
                  </div>

                  <h3 className="text-xl sm:text-2xl font-extrabold tracking-tight truncate">
                    {viewingStudent.name}
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-400 mt-0.5 truncate">
                    {viewingStudent.department} • <strong className="text-slate-200">{viewingStudent.semester}</strong>
                  </p>
                </div>
              </div>

              {/* Decorative glows */}
              <div className="absolute -right-8 -bottom-8 w-48 h-48 bg-indigo-500/15 rounded-full blur-2xl pointer-events-none" />
              <div className="absolute left-1/3 -top-8 w-48 h-48 bg-violet-500/15 rounded-full blur-2xl pointer-events-none" />
            </div>

            {/* Profile Scrollable Details Body */}
            <div className="flex-1 overflow-y-auto p-6 sm:p-7 space-y-6">
              {/* Highlight Cards */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1">
                    Semester
                  </span>
                  <span className="text-xs font-bold text-slate-800">
                    {viewingStudent.semester}
                  </span>
                </div>

                <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1">
                    Date of Birth
                  </span>
                  <span className="text-xs font-bold text-slate-800">
                    {viewingStudent.dob ? formatDOB(viewingStudent.dob) : '—'}
                  </span>
                </div>

                <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1">
                    Gender
                  </span>
                  <span className="text-xs font-bold text-slate-800">
                    {viewingStudent.gender || 'Not specified'}
                  </span>
                </div>

                <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1">
                    Blood Group
                  </span>
                  <span className="text-xs font-bold text-rose-600">
                    {viewingStudent.bloodGroup || '—'}
                  </span>
                </div>
              </div>

              {/* Academic Placement Details */}
              <div className="p-5 rounded-2xl bg-slate-50/70 border border-slate-200/80 space-y-3">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-indigo-700">
                  <GraduationCap className="w-4 h-4" />
                  <span>Academic & Institutional Details</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                  <div>
                    <span className="text-slate-500 font-medium">Department / Discipline:</span>
                    <p className="font-bold text-slate-800 mt-0.5">{viewingStudent.department}</p>
                  </div>
                  <div>
                    <span className="text-slate-500 font-medium">University Roll Number:</span>
                    <p className="font-mono font-bold text-slate-800 mt-0.5">{viewingStudent.rollNumber}</p>
                  </div>
                  <div>
                    <span className="text-slate-500 font-medium">Unique Registration ID:</span>
                    <p className="font-mono font-bold text-slate-800 mt-0.5">
                      {viewingStudent.registrationId || `STU-${viewingStudent.rollNumber}`}
                    </p>
                  </div>
                  <div>
                    <span className="text-slate-500 font-medium">Enrolled Academic Semester:</span>
                    <p className="font-bold text-slate-800 mt-0.5">{viewingStudent.semester}</p>
                  </div>
                </div>
              </div>

              {/* Personal & Contact Information */}
              <div className="p-5 rounded-2xl bg-slate-50/70 border border-slate-200/80 space-y-3">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-800">
                  <Phone className="w-4 h-4 text-indigo-600" />
                  <span>Contact & Communication Info</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                  <div>
                    <span className="text-slate-500 font-medium">Student Mobile Number:</span>
                    <p className="font-bold text-slate-800 mt-0.5">
                      {viewingStudent.phone || <span className="text-slate-400 font-normal">Not provided</span>}
                    </p>
                  </div>
                  <div>
                    <span className="text-slate-500 font-medium">Official Portal Email:</span>
                    <p className="font-bold text-indigo-700 mt-0.5">
                      {viewingStudent.email || <span className="text-slate-400 font-normal">Not assigned</span>}
                    </p>
                  </div>
                  <div>
                    <span className="text-slate-500 font-medium">Guardian / Parent Name:</span>
                    <p className="font-bold text-slate-800 mt-0.5">
                      {viewingStudent.guardianName || <span className="text-slate-400 font-normal">Not provided</span>}
                    </p>
                  </div>
                  <div>
                    <span className="text-slate-500 font-medium">Guardian Emergency Phone:</span>
                    <p className="font-bold text-slate-800 mt-0.5">
                      {viewingStudent.guardianPhone || <span className="text-slate-400 font-normal">Not provided</span>}
                    </p>
                  </div>
                  <div className="sm:col-span-2">
                    <span className="text-slate-500 font-medium">Residential / Permanent Address:</span>
                    <p className="font-medium text-slate-800 mt-0.5">
                      {viewingStudent.address || <span className="text-slate-400 font-normal">Not specified</span>}
                    </p>
                  </div>
                </div>
              </div>

              {/* Student Portal Account Security */}
              <div className="p-5 rounded-2xl bg-indigo-50/70 border border-indigo-100/90 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-indigo-950 mb-1">
                    <ShieldCheck className="w-4 h-4 text-indigo-600" />
                    <span>Student Portal Account</span>
                  </div>
                  <p className="text-xs text-indigo-900/80">
                    Login Email: <strong className="font-mono text-indigo-950">{viewingStudent.email}</strong>
                  </p>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Default password pattern: First Name + Birth Year (e.g.{' '}
                    <strong>{computeDefaultPassword(viewingStudent.firstName || viewingStudent.name, viewingStudent.dob) || 'FirstnameYear'}</strong>)
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    const st = viewingStudent;
                    setViewingStudent(null);
                    openEditModal(st);
                  }}
                  className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs shadow-sm flex items-center justify-center gap-1.5 cursor-pointer shrink-0 transition-all active:scale-95"
                >
                  <Edit2 className="w-3.5 h-3.5" />
                  <span>Edit Profile</span>
                </button>
              </div>
            </div>

            {/* Profile Modal Footer */}
            <div className="px-6 sm:px-8 py-4 border-t border-slate-100 bg-slate-50/80 flex items-center justify-between shrink-0">
              <button
                type="button"
                onClick={() => {
                  const st = viewingStudent;
                  setViewingStudent(null);
                  setIdCardStudent(st);
                }}
                className="px-4 py-2 text-xs font-bold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200/80 rounded-xl transition-all cursor-pointer flex items-center gap-1.5 active:scale-95 shadow-xs"
              >
                <Contact className="w-3.5 h-3.5" />
                <span>Student ID Card</span>
              </button>
              <button
                type="button"
                onClick={() => setViewingStudent(null)}
                className="px-5 py-2 text-xs font-bold text-slate-700 bg-white hover:bg-slate-100 border border-slate-200 rounded-xl transition-all cursor-pointer shadow-xs active:scale-95"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Institutional Student ID Card Modal */}
      {idCardStudent && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md animate-fade-in overflow-y-auto"
          onClick={() => setIdCardStudent(null)}
        >
          <div
            className="relative w-full max-w-md bg-white rounded-3xl shadow-2xl border border-teal-200/50 overflow-hidden flex flex-col my-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-4 bg-gradient-to-r from-slate-950 via-teal-950 to-slate-950 text-white flex items-center justify-between border-b border-teal-500/20">
              <span className="text-xs font-bold uppercase tracking-wider text-teal-300 flex items-center gap-2">
                <Contact className="w-4 h-4" />
                <span>Institutional Student ID Card</span>
              </span>
              <button
                type="button"
                onClick={() => setIdCardStudent(null)}
                className="p-1.5 text-slate-300 hover:text-white rounded-lg hover:bg-white/10 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Printable ID Card Container */}
            <div className="p-6 sm:p-7 bg-gradient-to-br from-slate-950 via-teal-950/90 to-indigo-950 flex justify-center relative overflow-hidden">
              <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(45,212,191,0.16),transparent_55%),radial-gradient(circle_at_bottom_left,rgba(99,102,241,0.18),transparent_55%)] pointer-events-none" />
              <div
                id="admin-student-id-card"
                className="w-full max-w-sm rounded-3xl bg-gradient-to-br from-slate-950 via-teal-950 to-indigo-950 border border-teal-400/25 text-white p-6 shadow-2xl relative overflow-hidden"
              >
                {/* Institutional Top Header */}
                <div className="flex items-center justify-between gap-3 pb-4 border-b border-white/10 relative z-10">
                  <div className="flex items-center gap-2.5">
                    <div className="p-1 rounded-xl bg-white/10 border border-white/20 backdrop-blur-md">
                      <SnitLogo size={30} className="w-7 h-7" />
                    </div>
                    <div>
                      <h3 className="font-extrabold text-[11px] tracking-tight text-white leading-tight uppercase">
                        Shrinathji Institute of Technology
                      </h3>
                      <p className="text-[9px] text-slate-300 tracking-wider">
                        Nathdwara, Raj. • AICTE Approved & RTU Affiliated
                      </p>
                    </div>
                  </div>
                  {/* Holographic RFID Chip Graphic */}
                  <div className="shrink-0">
                    <div className="w-9 h-6 rounded-md bg-gradient-to-tr from-amber-400 via-yellow-200 to-amber-500 shadow-inner border border-amber-200/60 p-0.5 flex flex-col justify-between">
                      <div className="flex justify-between h-0.5 border-b border-amber-600/30" />
                      <div className="text-[6px] font-mono font-black text-amber-950 text-center tracking-widest">
                        RFID
                      </div>
                      <div className="flex justify-between h-0.5 border-t border-amber-600/30" />
                    </div>
                  </div>
                </div>

                {/* Student Portrait & Primary Info */}
                <div className="py-4 relative z-10 flex items-center gap-3.5">
                  <div className="relative shrink-0">
                    <div className="w-16 h-16 rounded-2xl bg-gradient-to-tr from-indigo-600 to-violet-600 text-white font-black text-2xl flex items-center justify-center shadow-lg border-2 border-white/30">
                      {idCardStudent.name ? idCardStudent.name.charAt(0).toUpperCase() : '?'}
                    </div>
                    <span className="absolute -bottom-1 -right-1 p-0.5 rounded-full bg-emerald-500 text-white shadow-md">
                      <BadgeCheck className="w-3.5 h-3.5" />
                    </span>
                  </div>
                  <div className="space-y-1 min-w-0">
                    <h3 className="text-base font-black text-white tracking-tight truncate">
                      {idCardStudent.name}
                    </h3>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-mono font-bold text-slate-300">
                        Roll: {idCardStudent.rollNumber}
                      </span>
                    </div>
                    <div>
                      <span className="px-2 py-0.5 rounded-md bg-white/10 text-indigo-200 font-mono text-[10px] font-semibold border border-white/10">
                        {idCardStudent.registrationId || `STU-${idCardStudent.rollNumber}`}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Academic Coordinates Matrix */}
                <div className="grid grid-cols-2 gap-2 p-3 rounded-2xl bg-white/5 border border-white/10 backdrop-blur-md relative z-10 text-[10px]">
                  <div>
                    <span className="text-[9px] uppercase font-bold text-slate-400 block tracking-wider">
                      Department
                    </span>
                    <span className="font-semibold text-slate-200 line-clamp-1">
                      {idCardStudent.department}
                    </span>
                  </div>
                  <div>
                    <span className="text-[9px] uppercase font-bold text-slate-400 block tracking-wider">
                      Semester
                    </span>
                    <span className="font-semibold text-slate-200">
                      {idCardStudent.semester}
                    </span>
                  </div>
                  <div>
                    <span className="text-[9px] uppercase font-bold text-slate-400 block tracking-wider">
                      Blood Group
                    </span>
                    <span className="font-bold text-rose-300 inline-flex items-center gap-1">
                      <HeartPulse className="w-2.5 h-2.5 text-rose-400" />
                      <span>{idCardStudent.bloodGroup || 'O+'}</span>
                    </span>
                  </div>
                  <div>
                    <span className="text-[9px] uppercase font-bold text-slate-400 block tracking-wider">
                      Date of Birth
                    </span>
                    <span className="font-semibold text-slate-200">
                      {idCardStudent.dob ? formatDOB(idCardStudent.dob) : '—'}
                    </span>
                  </div>
                  <div>
                    <span className="text-[9px] uppercase font-bold text-slate-400 block tracking-wider">
                      Student Phone
                    </span>
                    <span className="font-semibold text-slate-200">
                      {idCardStudent.phone || '—'}
                    </span>
                  </div>
                  <div>
                    <span className="text-[9px] uppercase font-bold text-slate-400 block tracking-wider">
                      Valid Till
                    </span>
                    <span className="font-bold text-emerald-400">June 2027</span>
                  </div>
                </div>

                {/* Barcode & Security strip */}
                <div className="mt-3 pt-2.5 border-t border-white/10 text-center relative z-10">
                  <div className="h-6 w-44 mx-auto flex items-stretch justify-center gap-0.5 opacity-90">
                    {[1, 2, 1, 3, 1, 2, 3, 1, 1, 2, 3, 2, 1, 2, 1, 3, 2, 1, 2, 3, 1, 2, 1, 1, 3, 2].map((w, idx) => (
                      <div key={idx} className="bg-white" style={{ width: `${w * 1.3}px` }} />
                    ))}
                  </div>
                  <span className="font-mono text-[8px] tracking-widest text-slate-300 block mt-1">
                    *{idCardStudent.registrationId || idCardStudent.rollNumber}*
                  </span>
                </div>

                {/* Card Footer: Verification Badge */}
                <div className="pt-2.5 mt-2.5 border-t border-white/10 flex items-center justify-between relative z-10 text-[9px]">
                  <div className="flex items-center gap-1.5">
                    <div className="p-0.5 rounded bg-white/10 border border-white/20">
                      <QrCode className="w-5 h-5 text-white" />
                    </div>
                    <div className="text-slate-300 font-mono leading-tight text-[8px]">
                      <span className="font-bold text-white block">CAMPUS DIGITAL ID</span>
                      <span>SECURE-AUTH-2026</span>
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 text-[9px] font-bold">
                    <BadgeCheck className="w-2.5 h-2.5" />
                    <span>Official ID</span>
                  </span>
                </div>

                {/* Decorative ambient glow */}
                <div className="absolute -top-12 -right-12 w-36 h-36 bg-white/10 rounded-full blur-2xl pointer-events-none" />
                <div className="absolute -bottom-12 -left-12 w-36 h-36 bg-indigo-500/20 rounded-full blur-2xl pointer-events-none" />
              </div>
            </div>

            {/* Action Buttons */}
            <div className="p-4 bg-white border-t border-slate-100 flex items-center justify-between">
              <button
                type="button"
                onClick={() => setIdCardStudent(null)}
                className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-xl transition-colors cursor-pointer"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => printElementById('admin-student-id-card', `${idCardStudent?.name || 'Student'}_ID_Card`)}
                className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs rounded-xl shadow-md transition-all flex items-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print ID Card</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Interactive & Responsive Enroll & Issue Portal Modal */}
      {isModalOpen && (() => {
        const fullNamePreview = `${formData.firstName} ${formData.lastName}`.trim() || 'New Student';
        const regIdPreview = formData.rollNumber.trim()
          ? `STU-${formData.rollNumber.trim().replace(/[^A-Za-z0-9]/g, '')}`
          : 'STU-AUTO';
        const autoPassPreview = computeDefaultPassword(formData.firstName, formData.dob) || 'FirstnameYear';
        const effectivePassPreview = formData.password.trim() || (editingStudent ? '••••••••' : autoPassPreview);

        const step1Done = Boolean(formData.firstName.trim() && formData.rollNumber.trim() && formData.dob);
        const step2Done = Boolean(formData.phone.trim() || formData.guardianName.trim() || formData.address.trim() || formData.gender || formData.bloodGroup);
        const step3Done = Boolean(formData.email.trim());

        const completedCount = [
          formData.firstName.trim(),
          formData.rollNumber.trim(),
          formData.dob,
          formData.email.trim(),
          formData.phone.trim() || formData.guardianName.trim(),
        ].filter(Boolean).length;
        const progressPct = Math.round((completedCount / 5) * 100);

        const steps = [
          { id: 1, label: 'Identity', icon: GraduationCap, done: step1Done },
          { id: 2, label: 'Contact', icon: Phone, done: step2Done },
          { id: 3, label: 'Portal ID', icon: KeyRound, done: step3Done },
        ];

        return (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-5 bg-slate-950/80 backdrop-blur-md animate-fade-in overflow-y-auto"
            onClick={() => setIsModalOpen(false)}
          >
            <div
              className="relative w-full max-w-5xl bg-white rounded-3xl shadow-2xl border border-indigo-200/50 flex flex-col max-h-[95vh] overflow-hidden my-auto"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Header with Progress & Live Toggle */}
              <div className="relative px-5 sm:px-7 py-4 sm:py-5 bg-gradient-to-br from-slate-950 via-indigo-950 to-sky-950 text-white shrink-0 overflow-hidden border-b border-white/10">
                <div className="absolute -right-12 -top-12 w-48 h-48 bg-indigo-500/20 rounded-full blur-2xl pointer-events-none" />
                <div className="absolute left-1/3 -bottom-12 w-44 h-44 bg-sky-500/15 rounded-full blur-2xl pointer-events-none" />

                <div className="relative z-10 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-2xl bg-gradient-to-tr from-indigo-500 to-sky-500 text-white flex items-center justify-center shadow-lg border border-white/20 shrink-0">
                      <UserPlus className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <h3 className="text-base sm:text-xl font-extrabold tracking-tight truncate">
                          {editingStudent ? 'Edit Student & Portal Access' : 'Enroll & Issue Portal ID'}
                        </h3>
                        <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/30 text-[10px] font-bold text-emerald-300">
                          <Sparkles className="w-2.5 h-2.5" />
                          Interactive
                        </span>
                      </div>
                      <p className="text-[11px] sm:text-xs text-slate-300 mt-0.5 truncate">
                        {editingStudent
                          ? 'Update academic profile and portal login credentials'
                          : 'Guided enrollment with live digital ID & instant portal provisioning'}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setShowMobilePreview((v) => !v)}
                      className="lg:hidden px-2.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-[11px] font-bold text-sky-200 flex items-center gap-1.5 cursor-pointer transition-colors"
                    >
                      <Contact className="w-3.5 h-3.5" />
                      <span>{showMobilePreview ? 'Form' : 'Live Pass'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowAllSections((v) => !v)}
                      className={`hidden sm:inline-flex items-center px-2.5 py-1.5 rounded-xl border text-[11px] font-bold transition-colors cursor-pointer ${
                        showAllSections
                          ? 'bg-indigo-500 text-white border-indigo-400'
                          : 'bg-white/10 hover:bg-white/20 text-slate-200 border-white/15'
                      }`}
                    >
                      {showAllSections ? 'Guided Steps' : 'View All Fields'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsModalOpen(false)}
                      className="p-2 text-slate-300 hover:text-white hover:bg-white/10 rounded-xl transition-all cursor-pointer"
                      aria-label="Close registration dialog"
                    >
                      <X className="w-5 h-5" />
                    </button>
                  </div>
                </div>

                {/* Interactive Stepper & Completion Bar */}
                <div className="relative z-10 mt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto pb-0.5">
                    {steps.map((st) => {
                      const StepIcon = st.icon;
                      const isActive = !showAllSections && enrollStep === st.id;
                      return (
                        <button
                          key={st.id}
                          type="button"
                          onClick={() => {
                            setShowAllSections(false);
                            setShowMobilePreview(false);
                            setEnrollStep(st.id);
                          }}
                          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer shrink-0 ${
                            isActive
                              ? 'bg-white text-slate-900 shadow-md'
                              : st.done
                              ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/30 hover:bg-emerald-500/30'
                              : 'bg-white/10 text-slate-300 border border-white/10 hover:bg-white/15'
                          }`}
                        >
                          {st.done && !isActive ? (
                            <Check className="w-3.5 h-3.5 text-emerald-400" />
                          ) : (
                            <StepIcon className="w-3.5 h-3.5" />
                          )}
                          <span>{st.id}. {st.label}</span>
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex items-center gap-2.5 min-w-[140px]">
                    <div className="flex-1 h-2 bg-white/15 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-sky-400 to-emerald-400 transition-all duration-300 rounded-full"
                        style={{ width: `${progressPct}%` }}
                      />
                    </div>
                    <span className="text-[11px] font-mono font-bold text-sky-200 shrink-0">
                      {progressPct}%
                    </span>
                  </div>
                </div>
              </div>

              {/* Body: Responsive Form + Live Portal Pass Preview */}
              <div className="flex-1 overflow-hidden flex flex-col lg:flex-row bg-slate-50/70">
                {/* Left / Main Interactive Form */}
                <form
                  id="student-registration-form"
                  onSubmit={handleFormSubmit}
                  className={`flex-1 overflow-y-auto px-5 sm:px-7 py-5 sm:py-6 space-y-6 bg-white ${
                    showMobilePreview ? 'hidden lg:block' : 'block'
                  }`}
                >
                  {formError && (
                    <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 flex items-start gap-2.5 text-rose-700 text-xs font-semibold">
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{formError}</span>
                    </div>
                  )}

                  {/* Step 1: Academic & Core Identity */}
                  {(showAllSections || enrollStep === 1) && (
                    <div className="space-y-4 animate-fade-in">
                      <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-indigo-700">
                          <GraduationCap className="w-4 h-4" />
                          <span>Academic &amp; Core Identity</span>
                        </div>
                        <span className="text-[10px] font-bold text-rose-600 bg-rose-50 px-2 py-0.5 rounded-full border border-rose-100">
                          Required Fields
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-5 gap-y-4">
                        <div>
                          <label className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5">
                            <span>First Name *</span>
                          </label>
                          <input
                            type="text"
                            required
                            placeholder="e.g. Aarav"
                            value={formData.firstName}
                            onChange={(e) => handleFirstNameChange(e.target.value)}
                            className="w-full h-11 px-3.5 bg-slate-50/80 border border-slate-200 rounded-xl text-sm font-semibold text-slate-800 focus:outline-none focus:bg-white focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-600 transition-all"
                          />
                        </div>

                        <div>
                          <label className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5">
                            <span>Last Name / Surname</span>
                          </label>
                          <input
                            type="text"
                            placeholder="e.g. Sharma"
                            value={formData.lastName}
                            onChange={(e) => handleLastNameChange(e.target.value)}
                            className="w-full h-11 px-3.5 bg-slate-50/80 border border-slate-200 rounded-xl text-sm font-semibold text-slate-800 focus:outline-none focus:bg-white focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-600 transition-all"
                          />
                        </div>

                        <div>
                          <label className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5">
                            <span>Roll Number *</span>
                            <span className="text-[10px] font-mono font-semibold text-indigo-600 normal-case">
                              {regIdPreview}
                            </span>
                          </label>
                          <input
                            type="text"
                            required
                            placeholder="e.g. CS2026-042"
                            value={formData.rollNumber}
                            onChange={(e) => handleRollNumberChange(e.target.value)}
                            className="w-full h-11 px-3.5 bg-slate-50/80 border border-slate-200 rounded-xl text-sm font-mono font-bold text-slate-800 uppercase focus:outline-none focus:bg-white focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-600 transition-all"
                          />
                        </div>

                        <div>
                          <label className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5">
                            <span>Date of Birth *</span>
                            <span className="text-[10px] text-indigo-600 font-semibold normal-case">
                              {formData.dob ? formatDOB(formData.dob) : 'DD/MM/YYYY'}
                            </span>
                          </label>
                          <input
                            type="date"
                            required
                            value={formData.dob}
                            onChange={(e) => handleDobChange(e.target.value)}
                            className="w-full h-11 px-3.5 bg-slate-50/80 border border-slate-200 rounded-xl text-sm font-semibold text-slate-800 focus:outline-none focus:bg-white focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-600 transition-all"
                          />
                        </div>

                        <div>
                          <label className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5">
                            <span>Academic Department *</span>
                          </label>
                          <select
                            value={formData.department}
                            onChange={(e) => setFormData({ ...formData, department: e.target.value })}
                            className="w-full h-11 px-3.5 bg-slate-50/80 border border-slate-200 rounded-xl text-sm font-semibold text-slate-800 focus:outline-none focus:bg-white focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-600 cursor-pointer transition-all"
                          >
                            {DEPARTMENTS.map((dept) => (
                              <option key={dept} value={dept}>
                                {dept}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5">
                            <span>Target Semester *</span>
                          </label>
                          <select
                            value={formData.semester}
                            onChange={(e) => setFormData({ ...formData, semester: e.target.value })}
                            className="w-full h-11 px-3.5 bg-slate-50/80 border border-slate-200 rounded-xl text-sm font-semibold text-slate-800 focus:outline-none focus:bg-white focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-600 cursor-pointer transition-all"
                          >
                            {SEMESTERS.map((sem) => (
                              <option key={sem} value={sem}>
                                {sem}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Step 2: Personal & Guardian Contact */}
                  {(showAllSections || enrollStep === 2) && (
                    <div className="space-y-4 animate-fade-in">
                      <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-800">
                          <Phone className="w-4 h-4 text-indigo-600" />
                          <span>Personal &amp; Guardian Contact</span>
                        </div>
                        <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider">Optional</span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-5 gap-y-4">
                        {/* Interactive Gender Pills */}
                        <div>
                          <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5">
                            Gender
                          </label>
                          <div className="grid grid-cols-3 gap-2">
                            {['Male', 'Female', 'Other'].map((g) => (
                              <button
                                key={g}
                                type="button"
                                onClick={() => setFormData({ ...formData, gender: formData.gender === g ? '' : g })}
                                className={`h-11 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                                  formData.gender === g
                                    ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                                    : 'bg-slate-50/80 text-slate-700 border-slate-200 hover:bg-indigo-50 hover:border-indigo-200'
                                }`}
                              >
                                {g}
                              </button>
                            ))}
                          </div>
                        </div>

                        {/* Interactive Blood Group Pills */}
                        <div>
                          <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5">
                            Blood Group
                          </label>
                          <div className="grid grid-cols-4 gap-1.5">
                            {['A+', 'A-', 'B+', 'B-', 'O+', 'O-', 'AB+', 'AB-'].map((bg) => (
                              <button
                                key={bg}
                                type="button"
                                onClick={() => setFormData({ ...formData, bloodGroup: formData.bloodGroup === bg ? '' : bg })}
                                className={`py-1.5 rounded-lg text-[11px] font-bold border transition-all cursor-pointer ${
                                  formData.bloodGroup === bg
                                    ? 'bg-rose-600 text-white border-rose-600 shadow-xs'
                                    : 'bg-slate-50/80 text-slate-700 border-slate-200 hover:bg-rose-50 hover:border-rose-200'
                                }`}
                              >
                                {bg}
                              </button>
                            ))}
                          </div>
                        </div>

                        <div>
                          <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5">
                            Student Phone
                          </label>
                          <input
                            type="tel"
                            placeholder="+91 98765 43210"
                            value={formData.phone}
                            onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                            className="w-full h-11 px-3.5 bg-slate-50/80 border border-slate-200 rounded-xl text-sm font-medium text-slate-800 focus:outline-none focus:bg-white focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-600 transition-all"
                          />
                        </div>

                        <div>
                          <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5">
                            Guardian / Parent Name
                          </label>
                          <input
                            type="text"
                            placeholder="Father's or Guardian's Name"
                            value={formData.guardianName}
                            onChange={(e) => setFormData({ ...formData, guardianName: e.target.value })}
                            className="w-full h-11 px-3.5 bg-slate-50/80 border border-slate-200 rounded-xl text-sm font-medium text-slate-800 focus:outline-none focus:bg-white focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-600 transition-all"
                          />
                        </div>

                        <div>
                          <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5">
                            Guardian Phone
                          </label>
                          <input
                            type="tel"
                            placeholder="+91 98765 43210"
                            value={formData.guardianPhone}
                            onChange={(e) => setFormData({ ...formData, guardianPhone: e.target.value })}
                            className="w-full h-11 px-3.5 bg-slate-50/80 border border-slate-200 rounded-xl text-sm font-medium text-slate-800 focus:outline-none focus:bg-white focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-600 transition-all"
                          />
                        </div>

                        <div>
                          <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5">
                            Residential Address
                          </label>
                          <input
                            type="text"
                            placeholder="House / Street, City, State"
                            value={formData.address}
                            onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                            className="w-full h-11 px-3.5 bg-slate-50/80 border border-slate-200 rounded-xl text-sm font-medium text-slate-800 focus:outline-none focus:bg-white focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-600 transition-all"
                          />
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Step 3: Academic Portal Credentials */}
                  {(showAllSections || enrollStep === 3) && (
                    <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-br from-indigo-50/80 via-sky-50/60 to-violet-50/70 border border-indigo-200/80 space-y-4 animate-fade-in">
                      <div className="flex items-center justify-between pb-2 border-b border-indigo-200/60">
                        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-indigo-950">
                          <ShieldCheck className="w-4 h-4 text-indigo-600" />
                          <span>Academic Portal Credentials</span>
                        </div>
                        <span className="text-[10px] font-bold text-emerald-700 bg-emerald-100 px-2.5 py-0.5 rounded-full border border-emerald-200">
                          Auto-Provisioned
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-5 gap-y-4">
                        <div>
                          <label className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5">
                            <span>Login Email *</span>
                            {formData.rollNumber.trim() && (
                              <button
                                type="button"
                                onClick={() => {
                                  const clean = formData.rollNumber.trim().toLowerCase().replace(/[^a-z0-9]/g, '');
                                  if (clean) setFormData({ ...formData, email: `${clean}@snitn.edu` });
                                }}
                                className="text-[10px] font-bold text-indigo-600 hover:text-indigo-800 normal-case flex items-center gap-1 cursor-pointer"
                              >
                                <Mail className="w-3 h-3" />
                                <span>Auto @snitn.edu</span>
                              </button>
                            )}
                          </label>
                          <input
                            type="email"
                            required
                            placeholder="student@snitn.edu"
                            value={formData.email}
                            onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                            className="w-full h-11 px-3.5 bg-white border border-indigo-200/80 rounded-xl text-sm font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-600 transition-all"
                          />
                        </div>

                        <div>
                          <label className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5">
                            <span>{editingStudent ? 'New Password (Optional)' : 'Portal Password'}</span>
                            {!editingStudent && (
                              <button
                                type="button"
                                onClick={() =>
                                  setFormData({
                                    ...formData,
                                    password: computeDefaultPassword(formData.firstName, formData.dob),
                                  })
                                }
                                className="text-[10px] font-bold text-indigo-600 hover:text-indigo-800 normal-case flex items-center gap-1 cursor-pointer"
                              >
                                <RefreshCw className="w-3 h-3" />
                                <span>Reset Auto</span>
                              </button>
                            )}
                          </label>
                          <div className="relative">
                            <input
                              type={showFormPassword ? 'text' : 'password'}
                              placeholder={editingStudent ? 'Leave blank to keep existing' : autoPassPreview}
                              value={formData.password}
                              onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                              className="w-full h-11 pl-3.5 pr-10 bg-white border border-indigo-200/80 rounded-xl text-sm font-mono font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-600 transition-all"
                            />
                            <button
                              type="button"
                              onClick={() => setShowFormPassword((v) => !v)}
                              className="absolute inset-y-0 right-0 pr-3 flex items-center text-slate-400 hover:text-indigo-600 cursor-pointer"
                              aria-label={showFormPassword ? 'Hide password' : 'Show password'}
                            >
                              {showFormPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                            </button>
                          </div>
                          <span className="text-[11px] text-slate-600 mt-1.5 block">
                            {editingStudent ? (
                              'Enter at least 6 characters only if resetting password.'
                            ) : (
                              <>
                                Auto rule: <strong>First Name + Birth Year</strong> (e.g.{' '}
                                <strong className="text-indigo-600 font-mono font-bold">{autoPassPreview}</strong>)
                              </>
                            )}
                          </span>
                        </div>
                      </div>
                    </div>
                  )}
                </form>

                {/* Right Pane: Live Interactive Portal Pass & ID Preview */}
                <aside
                  className={`lg:w-80 xl:w-88 shrink-0 p-5 sm:p-6 bg-gradient-to-b from-slate-900 via-slate-950 to-indigo-950 text-white border-t lg:border-t-0 lg:border-l border-slate-800 flex flex-col justify-between gap-5 overflow-y-auto ${
                    showMobilePreview ? 'block' : 'hidden lg:flex'
                  }`}
                >
                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-extrabold uppercase tracking-widest text-sky-300">
                        Live Portal Pass Preview
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                          step1Done && step3Done
                            ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/30'
                            : 'bg-amber-500/20 text-amber-300 border-amber-400/30'
                        }`}
                      >
                        {step1Done && step3Done ? 'Ready to Issue' : 'In Progress'}
                      </span>
                    </div>

                    {/* Mini Live Digital ID Card */}
                    <div className="p-4 rounded-2xl bg-gradient-to-br from-slate-950 via-teal-950/90 to-indigo-950 border border-teal-400/25 shadow-xl space-y-3.5 relative overflow-hidden">
                      <div className="flex items-center gap-3">
                        <div className="w-12 h-12 rounded-xl bg-gradient-to-tr from-sky-500 to-indigo-600 text-white font-black text-lg flex items-center justify-center shrink-0 border border-white/25 shadow-md">
                          {fullNamePreview.charAt(0).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <h4 className="font-extrabold text-sm text-white truncate">{fullNamePreview}</h4>
                          <p className="text-[11px] font-mono text-sky-300 font-bold truncate">
                            {formData.rollNumber.trim() || 'ROLL-PENDING'}
                          </p>
                          <span className="inline-block mt-0.5 px-1.5 py-0.5 rounded bg-white/10 font-mono text-[9px] text-slate-300">
                            {regIdPreview}
                          </span>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-2 pt-2.5 border-t border-white/10 text-[10px]">
                        <div>
                          <span className="text-slate-400 block text-[9px] uppercase font-bold">Department</span>
                          <span className="text-slate-100 font-semibold line-clamp-1">{formData.department}</span>
                        </div>
                        <div>
                          <span className="text-slate-400 block text-[9px] uppercase font-bold">Semester</span>
                          <span className="text-slate-100 font-semibold">{formData.semester}</span>
                        </div>
                      </div>
                    </div>

                    {/* Issued Credentials Box */}
                    <div className="p-3.5 rounded-2xl bg-white/5 border border-white/10 space-y-2.5 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                          Issued Credentials
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            handleCopyText(
                              'Credentials',
                              `Email: ${formData.email || 'pending'}\nPassword: ${effectivePassPreview}\nReg ID: ${regIdPreview}`
                            )
                          }
                          className="text-[10px] font-bold text-sky-300 hover:text-white flex items-center gap-1 cursor-pointer"
                        >
                          {copiedField === 'Credentials' ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                          <span>Copy</span>
                        </button>
                      </div>
                      <div>
                        <span className="text-[10px] text-slate-400 block">Login Email</span>
                        <span className="font-mono text-[11px] text-white font-semibold break-all">
                          {formData.email.trim() || 'student@snitn.edu'}
                        </span>
                      </div>
                      <div>
                        <span className="text-[10px] text-slate-400 block">Password</span>
                        <span className="font-mono text-[11px] text-emerald-300 font-bold break-all">
                          {effectivePassPreview}
                        </span>
                      </div>
                    </div>
                  </div>

                  <p className="text-[10px] text-slate-400 leading-relaxed">
                    Submitting provisions the student profile, digital ID card, and instant Student Portal login in one step.
                  </p>
                </aside>
              </div>

              {/* Modal Sticky Footer with Step Navigation */}
              <div className="px-5 sm:px-7 py-3.5 sm:py-4 border-t border-slate-200/80 bg-slate-50/95 flex flex-wrap items-center justify-between gap-3 shrink-0">
                <div className="flex items-center gap-2">
                  {!showAllSections && enrollStep > 1 && (
                    <button
                      type="button"
                      onClick={() => setEnrollStep((s) => Math.max(1, s - 1))}
                      className="px-3.5 py-2 text-xs font-bold text-slate-700 bg-white hover:bg-slate-100 border border-slate-200 rounded-xl transition-all cursor-pointer flex items-center gap-1"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                      <span>Back</span>
                    </button>
                  )}
                  <span className="text-[11px] text-slate-500 font-medium hidden md:inline">
                    * Mandatory fields • Instant portal access
                  </span>
                </div>

                <div className="flex items-center gap-2.5 ml-auto">
                  <button
                    type="button"
                    onClick={() => setIsModalOpen(false)}
                    className="px-4 py-2.5 text-xs font-bold text-slate-700 bg-white hover:bg-slate-100 border border-slate-200 rounded-xl transition-all cursor-pointer active:scale-95"
                  >
                    Cancel
                  </button>

                  {!showAllSections && enrollStep < 3 ? (
                    <button
                      type="button"
                      onClick={() => setEnrollStep((s) => Math.min(3, s + 1))}
                      className="px-5 py-2.5 text-xs sm:text-sm font-bold text-white bg-gradient-to-r from-sky-600 to-indigo-600 hover:from-sky-500 hover:to-indigo-500 rounded-xl shadow-md transition-all cursor-pointer flex items-center gap-1.5 active:scale-98"
                    >
                      <span>Next Step</span>
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  ) : (
                    <button
                      type="submit"
                      form="student-registration-form"
                      disabled={submitting}
                      className="px-5 sm:px-6 py-2.5 text-xs sm:text-sm font-bold text-white bg-gradient-to-r from-indigo-600 via-indigo-700 to-violet-700 hover:from-indigo-700 hover:to-violet-800 rounded-xl shadow-md shadow-indigo-500/25 transition-all cursor-pointer disabled:opacity-50 active:scale-98 flex items-center gap-2"
                    >
                      {submitting ? (
                        <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                      ) : (
                        <>
                          <UserPlus className="w-4 h-4" />
                          <span>{editingStudent ? 'Update Student Record' : 'Enroll & Issue Portal ID'}</span>
                        </>
                      )}
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Delete Confirmation Modal */}
      <ConfirmModal
        isOpen={Boolean(deleteTarget)}
        title="Delete Student & Login Account"
        message={`Are you sure you want to delete ${deleteTarget?.name} (${deleteTarget?.rollNumber})? This will permanently delete both their student profile, attendance logs, and their student portal login access.`}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
        confirmText="Confirm Delete"
      />
    </div>
  );
};

export default StudentsView;
