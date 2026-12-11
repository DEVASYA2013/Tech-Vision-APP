import React, { useMemo, useState } from 'react';
import {
  Cake,
  Calendar,
  Clock,
  Gift,
  MessageCircle,
  Phone,
  Search,
  Sparkles,
  UserCheck,
  AlertCircle,
} from 'lucide-react';
import { useInstitute } from '../context/InstituteContext';
import {
  buildBirthdayWhatsAppMessage,
  categorizeStudentBirthdays,
  formatWhatsAppPhone,
  StudentBirthdayInfo,
} from '../utils/birthdayHelpers';
import { getStudentBatchNames } from '../utils/formatters';
import { useToast } from '../components/ui/Toast';

const MONTH_OPTIONS = [
  { value: 'all', label: 'All Months' },
  { value: '1', label: 'January' },
  { value: '2', label: 'February' },
  { value: '3', label: 'March' },
  { value: '4', label: 'April' },
  { value: '5', label: 'May' },
  { value: '6', label: 'June' },
  { value: '7', label: 'July' },
  { value: '8', label: 'August' },
  { value: '9', label: 'September' },
  { value: '10', label: 'October' },
  { value: '11', label: 'November' },
  { value: '12', label: 'December' },
];

export const Birthdays: React.FC = () => {
  const { students, settings, openStudentProfile } = useInstitute();
  const { showToast } = useToast();

  const [viewMode, setViewMode] = useState<'reminders' | 'all' | 'missing_dob'>('reminders');
  const [includeCompleted, setIncludeCompleted] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [monthFilter, setMonthFilter] = useState<string>('all');

  const eligibleStudents = useMemo(() => {
    return students.filter((s) => {
      if (s.status === 'cancelled' || s.status === 'inactive') return false;
      if (!includeCompleted && s.status === 'completed') return false;
      return true;
    });
  }, [students, includeCompleted]);

  const {
    cycle,
    todayBirthdays,
    soonBirthdays,
    cycleBirthdays,
    allWithDob,
    missingDobStudents,
  } = useMemo(() => categorizeStudentBirthdays(eligibleStudents), [eligibleStudents]);

  const matchesSearch = (b: StudentBirthdayInfo) => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    const s = b.student;
    return (
      s.fullName.toLowerCase().includes(q) ||
      (s.grNo || s.studentId).toLowerCase().includes(q) ||
      (s.courseName || '').toLowerCase().includes(q) ||
      (s.batchName || '').toLowerCase().includes(q) ||
      (s.mobile || '').includes(q) ||
      b.formattedBirthDate.toLowerCase().includes(q)
    );
  };

  const filteredToday = useMemo(() => todayBirthdays.filter(matchesSearch), [todayBirthdays, searchQuery]);
  const filteredSoon = useMemo(() => soonBirthdays.filter(matchesSearch), [soonBirthdays, searchQuery]);
  const filteredCycle = useMemo(() => cycleBirthdays.filter(matchesSearch), [cycleBirthdays, searchQuery]);

  const filteredAll = useMemo(() => {
    return allWithDob.filter((b) => {
      if (!matchesSearch(b)) return false;
      if (monthFilter !== 'all' && String(b.parsed.birthMonth) !== monthFilter) return false;
      return true;
    });
  }, [allWithDob, searchQuery, monthFilter]);

  const filteredMissingDob = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return missingDobStudents
      .filter((s) => {
        if (!q) return true;
        return (
          s.fullName.toLowerCase().includes(q) ||
          (s.grNo || s.studentId).toLowerCase().includes(q) ||
          (s.courseName || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => a.fullName.localeCompare(b.fullName));
  }, [missingDobStudents, searchQuery]);

  const handleOpenProfile = (student: StudentBirthdayInfo['student']) => {
    if (!openStudentProfile(student)) {
      showToast(`Could not open profile for ${student.fullName}.`, 'info');
    }
  };

  const getWhatsAppHref = (info: StudentBirthdayInfo): string | null => {
    const waNumber = formatWhatsAppPhone(info.student.mobile);
    if (!waNumber) return null;
    const message = buildBirthdayWhatsAppMessage(
      info.student,
      settings.instituteName,
      settings.phone,
      info.daysLeft
    );
    return `https://wa.me/${waNumber}?text=${encodeURIComponent(message)}`;
  };

  const totalInReminderView =
    filteredToday.length + filteredSoon.length + filteredCycle.length;

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      {/* Page Header & Cycle Banner */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight flex items-center gap-2.5">
            <Cake className="w-6 h-6 text-rose-600" />
            Student Birthdays & Wishes
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            {cycle.cycleModeDescription}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-xl text-xs font-semibold">
            <button
              type="button"
              onClick={() => setViewMode('reminders')}
              className={`px-3 py-1.5 rounded-lg transition whitespace-nowrap shrink-0 cursor-pointer ${
                viewMode === 'reminders'
                  ? 'bg-white text-slate-900 shadow-xs font-bold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Active Cycle ({todayBirthdays.length + soonBirthdays.length + cycleBirthdays.length})
            </button>
            <button
              type="button"
              onClick={() => setViewMode('all')}
              className={`px-3 py-1.5 rounded-lg transition whitespace-nowrap shrink-0 cursor-pointer ${
                viewMode === 'all'
                  ? 'bg-white text-slate-900 shadow-xs font-bold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              All Birthdays ({allWithDob.length})
            </button>
            {missingDobStudents.length > 0 && (
              <button
                type="button"
                onClick={() => setViewMode('missing_dob')}
                className={`px-3 py-1.5 rounded-lg transition whitespace-nowrap shrink-0 cursor-pointer ${
                  viewMode === 'missing_dob'
                    ? 'bg-white text-slate-900 shadow-xs font-bold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Missing DOB ({missingDobStudents.length})
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Top Overview KPI Strip (4 Balanced Cells) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="p-4 rounded-2xl bg-slate-900 text-white border border-slate-800 shadow-xs">
          <div className="text-[11px] font-semibold text-amber-300 flex items-center justify-between">
            <span>Birthdays Today</span>
            <Cake className="w-4 h-4 text-amber-400" />
          </div>
          <div className="mt-2 text-2xl font-black tabular-nums text-white">
            {todayBirthdays.length}
          </div>
          <div className="text-[11px] text-slate-300 mt-1">
            {cycle.todayFormatted} · Send wishes right now
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 shadow-xs">
          <div className="text-[11px] font-semibold text-amber-900 flex items-center justify-between">
            <span>Coming in 3 Days</span>
            <Clock className="w-4 h-4 text-amber-600" />
          </div>
          <div className="mt-2 text-2xl font-black tabular-nums text-amber-950">
            {soonBirthdays.length}
          </div>
          <div className="text-[11px] text-amber-800 mt-1">
            1 to 3 days remaining
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-xs">
          <div className="text-[11px] font-semibold text-cyan-800 flex items-center justify-between">
            <span>15-Day Cycle Window</span>
            <Calendar className="w-4 h-4 text-cyan-600" />
          </div>
          <div className="mt-2 text-2xl font-black tabular-nums text-slate-900">
            {cycleBirthdays.length}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            Cycle: {cycle.cycleLabel}
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-xs">
          <div className="text-[11px] font-semibold text-slate-600 flex items-center justify-between">
            <span>Recorded Birthdates</span>
            <UserCheck className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="mt-2 text-2xl font-black tabular-nums text-slate-900">
            {allWithDob.length}{' '}
            <span className="text-sm font-semibold text-slate-400">/ {eligibleStudents.length}</span>
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            {missingDobStudents.length === 0
              ? 'All eligible students have DOB'
              : `${missingDobStudents.length} student(s) missing DOB`}
          </div>
        </div>
      </div>

      {/* Filter & Search Toolbar */}
      <div className="p-4 rounded-2xl bg-white border border-slate-200/80 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by student name, GR.No, course, batch, mobile, or date..."
            className="w-full pl-10 pr-4 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-cyan-500 focus:bg-white text-slate-900"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {viewMode === 'all' && (
            <select
              value={monthFilter}
              onChange={(e) => setMonthFilter(e.target.value)}
              className="py-2 px-3 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-cyan-500 font-semibold text-slate-700"
            >
              {MONTH_OPTIONS.map((m) => (
                <option key={m.value} value={m.value}>
                  {m.label}
                </option>
              ))}
            </select>
          )}

          <button
            type="button"
            onClick={() => setIncludeCompleted((v) => !v)}
            className={`px-3 py-2 rounded-xl text-xs font-bold border transition whitespace-nowrap shrink-0 cursor-pointer ${
              includeCompleted
                ? 'bg-cyan-50 text-cyan-800 border-cyan-300'
                : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
            }`}
          >
            {includeCompleted ? 'Showing Active + Completed' : 'Active Students Only'}
          </button>
        </div>
      </div>

      {/* VIEW 1: ACTIVE REMINDER CYCLE (3 DISTINCT STYLES) */}
      {viewMode === 'reminders' && (
        <div className="space-y-6">
          {/* STYLE 1: TODAY'S BIRTHDAYS — Unique & Celebratory Dark Gold-Rose Spotlight */}
          {filteredToday.length > 0 && (
            <section className="rounded-3xl bg-gradient-to-br from-slate-950 via-rose-950 to-amber-950 p-6 sm:p-7 text-white shadow-xl border border-amber-500/30 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-white/10 pb-4">
                <div className="flex items-center gap-3.5">
                  <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-amber-400 via-rose-500 to-amber-300 text-slate-950 flex items-center justify-center shadow-lg shadow-amber-500/30 shrink-0">
                    <Gift className="w-6 h-6" />
                  </div>
                  <div>
                    <div className="text-xs font-bold text-amber-300 flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5" />
                      Today&apos;s Special Celebration · {cycle.todayFormatted}
                    </div>
                    <h3 className="text-lg sm:text-xl font-black text-white tracking-tight">
                      Happy Birthday Today ({filteredToday.length}{' '}
                      {filteredToday.length === 1 ? 'Student' : 'Students'})
                    </h3>
                  </div>
                </div>
                <div className="text-xs font-bold text-amber-200 bg-white/10 border border-amber-400/30 px-3.5 py-2 rounded-xl tabular-nums self-start sm:self-auto">
                  Today · 0 Days Left
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {filteredToday.map((info) => {
                  const s = info.student;
                  const waHref = getWhatsAppHref(info);
                  const batchList = getStudentBatchNames(s);
                  return (
                    <div
                      key={s.id}
                      className="p-5 rounded-2xl bg-white/10 backdrop-blur-xs border border-amber-400/30 flex flex-col justify-between gap-4 hover:bg-white/15 transition"
                    >
                      <div className="flex items-start gap-4">
                        <div className="w-14 h-14 rounded-2xl bg-gradient-to-tr from-amber-400 to-rose-500 text-slate-950 font-black text-lg flex items-center justify-center shrink-0 shadow-md">
                          {s.fullName.slice(0, 2).toUpperCase()}
                        </div>
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold text-amber-300">
                            <span className="font-mono">{s.grNo || s.studentId}</span>
                            <span aria-hidden="true">·</span>
                            <span>Born {info.formattedBirthDate}</span>
                            {info.turningAge !== null && info.turningAge > 0 && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="text-white">Turning {info.turningAge}</span>
                              </>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => handleOpenProfile(s)}
                            className="text-base sm:text-lg font-black text-white hover:text-amber-300 hover:underline underline-offset-2 text-left transition cursor-pointer block truncate max-w-full"
                            title={`Open full profile of ${s.fullName}`}
                          >
                            {s.fullName}
                          </button>
                          <div className="text-xs text-slate-200 truncate">
                            {s.courseName}
                            {batchList.length > 0 ? ` · ${batchList.join(' + ')}` : ''}
                          </div>
                          {s.mobile && (
                            <div className="text-[11px] text-amber-200/90 font-medium tabular-nums pt-0.5">
                              Mobile: {s.mobile}
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-white/10">
                        <span className="text-xs font-black text-amber-300 tabular-nums">
                          Celebrating Today (0 days left)
                        </span>
                        <div className="flex items-center gap-2">
                          {s.mobile && (
                            <a
                              href={`tel:${s.mobile.replace(/[^\d+]/g, '')}`}
                              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-bold transition whitespace-nowrap shrink-0"
                            >
                              <Phone className="w-3.5 h-3.5" />
                              Call
                            </a>
                          )}
                          {waHref && (
                            <a
                              href={waHref}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#25D366] hover:bg-[#1ebe5a] text-slate-950 text-xs font-black transition shadow-lg shadow-emerald-950/30 whitespace-nowrap shrink-0"
                            >
                              <MessageCircle className="w-4 h-4 fill-slate-950" />
                              Send Birthday Wish
                            </a>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* STYLE 2: COMING IN 3 DAYS — Urgent Amber Countdown Cards */}
          {filteredSoon.length > 0 && (
            <section className="rounded-2xl bg-amber-50/90 border-2 border-amber-300 p-5 sm:p-6 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-amber-200 pb-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-amber-500 text-slate-950 flex items-center justify-center shrink-0">
                    <Clock className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-base font-black text-amber-950">
                      Coming in Next 3 Days ({filteredSoon.length}{' '}
                      {filteredSoon.length === 1 ? 'Student' : 'Students'})
                    </h3>
                    <p className="text-xs text-amber-800">
                      Advance reminder for birthdays within 1 to 3 days so you can prepare wishes ahead of time.
                    </p>
                  </div>
                </div>
                <span className="text-xs font-extrabold text-amber-900 bg-amber-200/70 px-3 py-1 rounded-lg self-start sm:self-auto">
                  1 – 3 Days Countdown
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
                {filteredSoon.map((info) => {
                  const s = info.student;
                  const waHref = getWhatsAppHref(info);
                  const batchList = getStudentBatchNames(s);
                  const daysLabel =
                    info.daysLeft === 1 ? 'Tomorrow (1 day left)' : `In ${info.daysLeft} days (${info.daysLeft} days left)`;
                  return (
                    <div
                      key={s.id}
                      className="p-4 rounded-xl bg-white border border-amber-200 flex flex-col justify-between gap-3 hover:border-amber-400 transition"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center justify-between gap-2 text-[11px]">
                          <span className="font-mono font-bold text-amber-800">
                            {s.grNo || s.studentId}
                          </span>
                          <span className="font-extrabold text-amber-700 tabular-nums">
                            {daysLabel}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleOpenProfile(s)}
                          className="font-black text-sm text-slate-900 hover:text-cyan-700 hover:underline underline-offset-2 text-left transition cursor-pointer block truncate max-w-full"
                          title={`Open full profile of ${s.fullName}`}
                        >
                          {s.fullName}
                        </button>
                        <div className="text-xs font-bold text-slate-700 tabular-nums">
                          Birthdate: {info.formattedBirthDate}
                          {info.turningAge !== null && info.turningAge > 0
                            ? ` · Turning ${info.turningAge}`
                            : ''}
                        </div>
                        <div className="text-[11px] text-slate-500 truncate">
                          {s.courseName}
                          {batchList.length > 0 ? ` · ${batchList.join(' + ')}` : ''}
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-2.5 border-t border-amber-100">
                        <span className="text-[11px] text-slate-500 font-medium tabular-nums truncate">
                          {s.mobile || 'No phone'}
                        </span>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {s.mobile && (
                            <a
                              href={`tel:${s.mobile.replace(/[^\d+]/g, '')}`}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-[11px] font-bold transition whitespace-nowrap shrink-0"
                            >
                              <Phone className="w-3 h-3" />
                              Call
                            </a>
                          )}
                          {waHref && (
                            <a
                              href={waHref}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold transition whitespace-nowrap shrink-0"
                            >
                              <MessageCircle className="w-3.5 h-3.5" />
                              WhatsApp
                            </a>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* STYLE 3: 15-DAY CYCLE WINDOW — Clean Structured SaaS Table */}
          <section className="rounded-2xl bg-white border border-slate-200 shadow-xs overflow-hidden">
            <div className="p-4 sm:p-5 border-b border-slate-100 bg-slate-50 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-black text-slate-900 flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-cyan-600" />
                  15-Day Cycle Birthdays ({cycle.cycleLabel})
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Upcoming birthdays in the current half-month reminder window ({filteredCycle.length}{' '}
                  {filteredCycle.length === 1 ? 'student' : 'students'}).
                </p>
              </div>
              <span className="text-xs font-bold text-cyan-800 bg-cyan-50 border border-cyan-200 px-3 py-1 rounded-lg self-start sm:self-auto">
                Window: {cycle.cycleLabel}
              </span>
            </div>

            {filteredCycle.length === 0 ? (
              <div className="py-10 px-6 text-center text-xs text-slate-400">
                {totalInReminderView === 0
                  ? `No student birthdays fall in the ${cycle.cycleLabel} window${searchQuery ? ` matching "${searchQuery}"` : ''}. Switch to "All Birthdays" above to browse the full year.`
                  : 'All birthdays in the current cycle are shown in the Today or Coming in 3 Days highlights above.'}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-white text-slate-600 font-bold border-b border-slate-200">
                    <tr>
                      <th className="py-3 px-4">GR.No</th>
                      <th className="py-3 px-4">Student Name</th>
                      <th className="py-3 px-4">Course & Batch</th>
                      <th className="py-3 px-4">Birthdate</th>
                      <th className="py-3 px-4">Remaining Days</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredCycle.map((info) => renderTableRow(info, handleOpenProfile, getWhatsAppHref))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}

      {/* VIEW 2: ALL STUDENTS WITH BIRTHDAYS (Full Year / Month Filter) */}
      {viewMode === 'all' && (
        <section className="rounded-2xl bg-white border border-slate-200 shadow-xs overflow-hidden">
          <div className="p-4 sm:p-5 border-b border-slate-100 bg-slate-50 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-black text-slate-900">
                All Student Birthdays Sorted by Upcoming Date ({filteredAll.length})
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Full birthday directory across the calendar year with remaining days left and instant WhatsApp wishes.
              </p>
            </div>
          </div>

          {filteredAll.length === 0 ? (
            <div className="py-12 px-6 text-center space-y-2">
              <Cake className="w-8 h-8 text-slate-300 mx-auto" />
              <div className="text-sm font-bold text-slate-700">No birthdays found</div>
              <p className="text-xs text-slate-400">
                {allWithDob.length === 0
                  ? 'Add Date of Birth to student profiles in Student Directory to start receiving birthday reminders.'
                  : 'Try clearing the search box or choosing a different month filter.'}
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-white text-slate-600 font-bold border-b border-slate-200">
                  <tr>
                    <th className="py-3 px-4">GR.No</th>
                    <th className="py-3 px-4">Student Name</th>
                    <th className="py-3 px-4">Course & Batch</th>
                    <th className="py-3 px-4">Birthdate</th>
                    <th className="py-3 px-4">Remaining Days</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredAll.map((info) => renderTableRow(info, handleOpenProfile, getWhatsAppHref))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* VIEW 3: STUDENTS MISSING DATE OF BIRTH */}
      {viewMode === 'missing_dob' && (
        <section className="rounded-2xl bg-white border border-slate-200 shadow-xs overflow-hidden">
          <div className="p-4 sm:p-5 border-b border-slate-100 bg-slate-50 flex items-center gap-2.5">
            <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
            <div>
              <h3 className="text-sm font-black text-slate-900">
                Students Missing Date of Birth ({filteredMissingDob.length})
              </h3>
              <p className="text-xs text-slate-500">
                Click any student&apos;s name below to open their profile and enter their Date of Birth.
              </p>
            </div>
          </div>

          {filteredMissingDob.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-400">
              All matching students already have a Date of Birth recorded.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-white text-slate-600 font-bold border-b border-slate-200">
                  <tr>
                    <th className="py-3 px-4">GR.No</th>
                    <th className="py-3 px-4">Student Name</th>
                    <th className="py-3 px-4">Course</th>
                    <th className="py-3 px-4">Mobile</th>
                    <th className="py-3 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredMissingDob.map((s) => (
                    <tr key={s.id} className="hover:bg-slate-50 transition">
                      <td className="py-3 px-4 font-mono font-bold text-cyan-800 whitespace-nowrap">
                        {s.grNo || s.studentId}
                      </td>
                      <td className="py-3 px-4">
                        <button
                          type="button"
                          onClick={() => openStudentProfile(s)}
                          className="font-bold text-slate-900 hover:text-cyan-700 hover:underline underline-offset-2 text-left transition cursor-pointer"
                        >
                          {s.fullName}
                        </button>
                      </td>
                      <td className="py-3 px-4 text-slate-600">{s.courseName}</td>
                      <td className="py-3 px-4 text-slate-600 tabular-nums">{s.mobile || '—'}</td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => openStudentProfile(s)}
                          className="px-3 py-1.5 rounded-lg bg-cyan-50 hover:bg-cyan-100 text-cyan-800 border border-cyan-200 text-[11px] font-bold transition cursor-pointer"
                        >
                          Open Profile
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
    </div>
  );
};

function renderTableRow(
  info: StudentBirthdayInfo,
  handleOpenProfile: (student: StudentBirthdayInfo['student']) => void,
  getWhatsAppHref: (info: StudentBirthdayInfo) => string | null
) {
  const s = info.student;
  const waHref = getWhatsAppHref(info);
  const batchList = getStudentBatchNames(s);

  const daysText =
    info.daysLeft === 0
      ? 'Today (0 days left)'
      : info.daysLeft === 1
      ? 'Tomorrow (1 day left)'
      : `${info.daysLeft} days left`;

  const rowHighlight =
    info.tier === 'today'
      ? 'bg-rose-50/70 hover:bg-rose-50'
      : info.tier === 'within_3_days'
      ? 'bg-amber-50/50 hover:bg-amber-50'
      : 'hover:bg-slate-50';

  const daysColor =
    info.tier === 'today'
      ? 'text-rose-700 font-black'
      : info.tier === 'within_3_days'
      ? 'text-amber-700 font-extrabold'
      : 'text-cyan-800 font-bold';

  return (
    <tr key={s.id} className={`${rowHighlight} transition`}>
      <td className="py-3 px-4 font-mono font-bold text-cyan-800 whitespace-nowrap">
        {s.grNo || s.studentId}
      </td>
      <td className="py-3 px-4">
        <button
          type="button"
          onClick={() => handleOpenProfile(s)}
          className="font-bold text-slate-900 hover:text-cyan-700 hover:underline underline-offset-2 text-left transition cursor-pointer"
          title={`View full profile for ${s.fullName}`}
        >
          {s.fullName}
        </button>
        {s.mobile && (
          <div className="text-[11px] text-slate-400 tabular-nums mt-0.5">{s.mobile}</div>
        )}
      </td>
      <td className="py-3 px-4">
        <div className="font-semibold text-slate-800">{s.courseName}</div>
        {batchList.length > 0 && (
          <div className="text-[11px] text-slate-500 truncate max-w-[220px]">
            {batchList.join(' + ')}
          </div>
        )}
      </td>
      <td className="py-3 px-4 whitespace-nowrap tabular-nums">
        <div className="font-bold text-slate-900">{info.formattedBirthDate}</div>
        {info.turningAge !== null && info.turningAge > 0 && (
          <div className="text-[11px] text-slate-500">Turning {info.turningAge}</div>
        )}
      </td>
      <td className={`py-3 px-4 whitespace-nowrap tabular-nums ${daysColor}`}>
        {daysText}
      </td>
      <td className="py-3 px-4 text-right whitespace-nowrap">
        <div className="inline-flex items-center justify-end gap-1.5">
          {s.mobile && (
            <a
              href={`tel:${s.mobile.replace(/[^\d+]/g, '')}`}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-bold transition whitespace-nowrap shrink-0"
              title={`Call ${s.fullName}`}
            >
              <Phone className="w-3 h-3" />
              Call
            </a>
          )}
          {waHref && (
            <a
              href={waHref}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold transition whitespace-nowrap shrink-0"
              title={`Send Birthday WhatsApp wish to ${s.fullName}`}
            >
              <MessageCircle className="w-3.5 h-3.5" />
              WhatsApp
            </a>
          )}
        </div>
      </td>
    </tr>
  );
}
