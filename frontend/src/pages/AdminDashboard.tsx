
import { useEffect, useState, type FormEvent } from 'react';
import { api, errorText, fileUrl } from '../services/api';
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Tooltip,
  Legend,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid
} from 'recharts';

type Complaint = {
  id: number;
  title: string;
  description: string;
  category: string;
  address: string;
  latitude: number;
  longitude: number;
  status: string;
  image?: string;
  citizen_name: string;
  citizen_phone: string;
  assigned_worker_id: number | null;
  severity?: string;
  suggested_action?: string;
  priority?: 'High' | 'Medium' | 'Low';
  deadline_days?: number | null;
  deadline_at?: string | null;
  resolution_image?: string | null;
  completion_remarks?: string | null;
  rejection_remarks?: string | null;
  verified_at?: string | null;
  worker_name?: string | null;
  worker_latitude?: number | null;
  worker_longitude?: number | null;
  worker_is_sharing?: number | boolean;
  worker_location_updated_at?: string | null;
};

type Worker = {
  id: number;
  full_name: string;
  email: string;
  phone?: string;
  departments?: string | null;
  department_ids?: string | null;
};

type Department = {
  id: number;
  name: string;
  description: string;
  category_count?: number;
};

type Category = {
  id: number;
  name: string;
  description: string;
  department_id: number;
  department_name: string;
};

type DepartmentStat = {
  department: string;
  category: string;
  total: number;
};

type Tab =
  | 'dashboard'
  | 'departments'
  | 'categories'
  | 'workers'
  | 'complaints'
  | 'reports'
  | 'database';

export default function AdminDashboard() {
  const [tab, setTab] = useState<Tab>('dashboard');
  const [darkMode, setDarkMode] = useState(true);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');

  const [complaints, setComplaints] = useState<Complaint[]>([]);
  const [workers, setWorkers] = useState<Worker[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [departmentStats, setDepartmentStats] = useState<DepartmentStat[]>([]);
  const [dbOverview, setDbOverview] = useState<{connected:boolean;database?:string;server_time?:string;tables:{name:string;count:number}[]}>({connected:false,tables:[]});
  const [dbTable, setDbTable] = useState('users');
  const [dbSearch, setDbSearch] = useState('');
  const [dbRows, setDbRows] = useState<Record<string, unknown>[]>([]);
  const [dbColumns, setDbColumns] = useState<string[]>([]);
  const [dbTotal, setDbTotal] = useState(0);
  const [dbLoading, setDbLoading] = useState(false);
  const [dbError, setDbError] = useState('');

  const [selected, setSelected] = useState<Record<number, string>>({});
  const [assignmentSettings, setAssignmentSettings] = useState<Record<number, { priority: string; deadlineDays: number }>>({});
  const [workerName, setWorkerName] = useState('');
  const [workerEmail, setWorkerEmail] = useState('');
  const [workerPhone, setWorkerPhone] = useState('');
  const [workerPassword, setWorkerPassword] = useState('');
  const [workerDepartmentIds, setWorkerDepartmentIds] = useState<string[]>([]);
  const [workerDepartmentEdits, setWorkerDepartmentEdits] = useState<Record<number, string[]>>({});
  const [filterStatus, setFilterStatus] = useState('All');
  const [filterPriority, setFilterPriority] = useState('All');
  const [filterDepartment, setFilterDepartment] = useState('All');

  const [departmentName, setDepartmentName] = useState('');
  const [departmentDescription, setDepartmentDescription] = useState('');
  const [editingDepartment, setEditingDepartment] = useState<number | null>(null);

  const [categoryName, setCategoryName] = useState('');
  const [categoryDescription, setCategoryDescription] = useState('');
  const [categoryDepartment, setCategoryDepartment] = useState('');
  const [editingCategory, setEditingCategory] = useState<number | null>(null);

  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [busyAssignmentId, setBusyAssignmentId] = useState<number | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  // Load each admin resource independently. A failure in worker management
  // must not prevent complaints, departments or reports from rendering.
  const loadData = async () => {
    const requests = await Promise.allSettled([
      api.get('/admin/complaints'),
      api.get('/admin/workers'),
      api.get('/admin/departments'),
      api.get('/admin/categories'),
      api.get('/admin/department-stats')
    ]);

    const [c, w, d, cat, stats] = requests;
    const failures: string[] = [];

    if (c.status === 'fulfilled') setComplaints(Array.isArray(c.value.data) ? c.value.data : []);
    else failures.push(`Complaints: ${errorText(c.reason)}`);

    if (w.status === 'fulfilled') setWorkers(Array.isArray(w.value.data) ? w.value.data : []);
    else failures.push(`Workers: ${errorText(w.reason)}`);

    if (d.status === 'fulfilled') setDepartments(Array.isArray(d.value.data) ? d.value.data : []);
    else failures.push(`Departments: ${errorText(d.reason)}`);

    if (cat.status === 'fulfilled') setCategories(Array.isArray(cat.value.data) ? cat.value.data : []);
    else failures.push(`Categories: ${errorText(cat.reason)}`);

    if (stats.status === 'fulfilled') setDepartmentStats(Array.isArray(stats.value.data) ? stats.value.data : []);
    else failures.push(`Department reports: ${errorText(stats.reason)}`);

    if (failures.length) setError(failures.join(' | '));
    else setError('');
  };

  const loadDatabaseOverview = async () => {
    setDbLoading(true); setDbError('');
    try {
      const response = await api.get('/admin/database/overview');
      setDbOverview(response.data);
      const available = response.data.tables || [];
      if (available.length && !available.some((t: {name:string}) => t.name === dbTable)) setDbTable(available[0].name);
    } catch (e) { setDbError(errorText(e)); setDbOverview({connected:false,tables:[]}); }
    finally { setDbLoading(false); }
  };

  const loadDatabaseRows = async (table = dbTable, search = dbSearch) => {
    setDbLoading(true); setDbError('');
    try {
      const response = await api.get(`/admin/database/tables/${encodeURIComponent(table)}`, { params: { search, limit: 50 } });
      setDbRows(Array.isArray(response.data.rows) ? response.data.rows : []);
      setDbColumns(Array.isArray(response.data.columns) ? response.data.columns : []);
      setDbTotal(Number(response.data.total || 0));
    } catch (e) { setDbRows([]); setDbColumns([]); setDbError(errorText(e)); }
    finally { setDbLoading(false); }
  };

  useEffect(() => { if (tab === 'database') { loadDatabaseOverview(); loadDatabaseRows(dbTable, dbSearch); } }, [tab]);
  useEffect(() => { if (tab === 'database') loadDatabaseRows(dbTable, dbSearch); }, [dbTable]);

  useEffect(() => {
    loadData();
  }, []);

  const handleRefresh = async () => {
    setRefreshing(true);
    await loadData();
    setRefreshing(false);
  };

  const notify = (text: string) => {
    setMessage(text);
    setError('');
  };

  // Department add and edit
  const saveDepartment = async (e: FormEvent) => {
    e.preventDefault();

    if (!departmentName.trim()) {
      setError('Enter a department name.');
      return;
    }

    try {
      setBusy(true);

      const data = {
        name: departmentName.trim(),
        description: departmentDescription.trim()
      };

      if (editingDepartment) {
        await api.put(`/admin/departments/${editingDepartment}`, data);
        notify('Department updated successfully.');
      } else {
        await api.post('/admin/departments', data);
        notify('Department added successfully.');
      }

      setDepartmentName('');
      setDepartmentDescription('');
      setEditingDepartment(null);
      await loadData();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  const editDepartment = (d: Department) => {
    setEditingDepartment(d.id);
    setDepartmentName(d.name);
    setDepartmentDescription(d.description || '');
  };

  const deleteDepartment = async (id: number) => {
    if (!window.confirm('Delete this department?')) return;

    try {
      await api.delete(`/admin/departments/${id}`);
      notify('Department deleted successfully.');
      await loadData();
    } catch (e) {
      setError(errorText(e));
    }
  };

  // Category add and edit
  const saveCategory = async (e: FormEvent) => {
    e.preventDefault();

    if (!categoryName.trim() || !categoryDepartment) {
      setError('Enter a category name and select a department.');
      return;
    }

    try {
      setBusy(true);

      const data = {
        name: categoryName.trim(),
        description: categoryDescription.trim(),
        department_id: Number(categoryDepartment)
      };

      if (editingCategory) {
        await api.put(`/admin/categories/${editingCategory}`, data);
        notify('Category updated successfully.');
      } else {
        await api.post('/admin/categories', data);
        notify('Category added successfully.');
      }

      setCategoryName('');
      setCategoryDescription('');
      setCategoryDepartment('');
      setEditingCategory(null);
      await loadData();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  const editCategory = (c: Category) => {
    setEditingCategory(c.id);
    setCategoryName(c.name);
    setCategoryDescription(c.description || '');
    setCategoryDepartment(String(c.department_id));
  };

  const deleteCategory = async (id: number) => {
    if (!window.confirm('Delete this category?')) return;

    try {
      await api.delete(`/admin/categories/${id}`);
      notify('Category deleted successfully.');
      await loadData();
    } catch (e) {
      setError(errorText(e));
    }
  };

  // Assign worker to complaint
  const assign = async (complaintId: number) => {
    const workerId = selected[complaintId];

    if (!workerId) {
      setError('Please select a worker first.');
      return;
    }

    try {
      setBusyAssignmentId(complaintId);
      setError('');
      const settings = assignmentSettings[complaintId] || { priority: 'Medium', deadlineDays: 15 };
      await api.put(`/admin/complaints/${complaintId}/assign`, {
        workerId: Number(workerId),
        priority: settings.priority,
        deadlineDays: Number(settings.deadlineDays)
      });

      notify(`Worker assigned to complaint #${complaintId}.`);
      await loadData();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusyAssignmentId(null);
    }
  };

  const saveWorkerDepartments = async (worker: Worker) => {
    const currentIds = String(worker.department_ids || '')
      .split(',')
      .map(value => value.trim())
      .filter(Boolean);
    const selectedIds = workerDepartmentEdits[worker.id] ?? currentIds;
    if (!selectedIds.length) {
      setError('Select at least one department for every worker.');
      return;
    }
    try {
      setBusy(true);
      setError('');
      await api.put(`/admin/workers/${worker.id}/departments`, {
        department_ids: selectedIds.map(Number)
      });
      notify(`Departments updated for ${worker.full_name}.`);
      await loadData();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  const createWorker = async (e: FormEvent) => {
    e.preventDefault();
    if (!workerDepartmentIds.length) {
      setError('Select at least one department for this worker.');
      return;
    }
    try {
      setBusy(true);
      setError('');
      await api.post('/admin/workers', {
        full_name: workerName.trim(),
        email: workerEmail.trim().toLowerCase(),
        phone: workerPhone.trim(),
        password: workerPassword,
        department_ids: workerDepartmentIds.map(Number)
      });
      setWorkerName('');
      setWorkerEmail('');
      setWorkerPhone('');
      setWorkerPassword('');
      setWorkerDepartmentIds([]);
      notify('Worker account created successfully.');
      await loadData();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  const verifyProof = async (id: number) => {
    if (!window.confirm(`Approve resolution proof for complaint #${id}?`)) return;
    try { await api.put(`/admin/complaints/${id}/verify`); notify(`Complaint #${id} verified and resolved.`); await loadData(); }
    catch (e) { setError(errorText(e)); }
  };

  const rejectProof = async (id: number) => {
    const reason = window.prompt('Enter the reason for rejecting this proof:');
    if (!reason?.trim()) return;
    try { await api.put(`/admin/complaints/${id}/reject`, { reason: reason.trim() }); notify(`Proof for complaint #${id} rejected.`); await loadData(); }
    catch (e) { setError(errorText(e)); }
  };

  // Map complaint category to department
  const getDepartment = (category: string) => {
    return categories.find(c => c.name === category)?.department_name
      || 'General Administration';
  };

  const getEligibleWorkers = (category: string) => {
    const matchingDepartmentIds = categories
      .filter(c => c.name === category)
      .map(c => Number(c.department_id));
    if (!matchingDepartmentIds.length) return workers;
    return workers.filter(worker => {
      const ids = String(worker.department_ids || '')
        .split(',')
        .map(value => Number(value.trim()))
        .filter(Number.isFinite);
      return ids.some(id => matchingDepartmentIds.includes(id));
    });
  };

  // Filter complaints
  const filteredComplaints = complaints.filter(c => {
    const statusMatch =
      filterStatus === 'All' || c.status === filterStatus;

    const departmentMatch =
      filterDepartment === 'All' ||
      getDepartment(c.category) === filterDepartment;
    const priorityMatch = filterPriority === 'All' || (c.priority || 'Medium') === filterPriority;

    const searchMatch =
      !searchTerm.trim() ||
      [
        c.title,
        c.description,
        c.category,
        c.address,
        c.citizen_name,
        String(c.id)
      ].some(value =>
        String(value || '')
          .toLowerCase()
          .includes(searchTerm.trim().toLowerCase())
      );

    return statusMatch && departmentMatch && priorityMatch && searchMatch;
  });

  // Complaint totals
  const pending = complaints.filter(c => c.status === 'Pending').length;
 const assigned = complaints.filter(c => c.assigned_worker_id != null).length;
  const inProgress = complaints.filter(c => c.status === 'In Progress').length;
  const resolved = complaints.filter(c => c.status === 'Resolved').length;
  const pendingVerification = complaints.filter(c => c.status === 'Pending Verification').length;
  const overdue = complaints.filter(c => c.deadline_at && new Date(c.deadline_at).getTime() < Date.now() && c.status !== 'Resolved').length;
  const highPriority = complaints.filter(c => c.priority === 'High').length;
  const mediumPriority = complaints.filter(c => c.priority === 'Medium' || !c.priority).length;
  const lowPriority = complaints.filter(c => c.priority === 'Low').length;
  const workload = workers.map(w => ({ ...w, pending_tasks: complaints.filter(c => c.assigned_worker_id === w.id && c.status !== 'Resolved').length, completed_tasks: complaints.filter(c => c.assigned_worker_id === w.id && c.status === 'Resolved').length }));

  // Department report
  const departmentsReport = departmentStats.reduce<
    { department: string; total: number; categories: DepartmentStat[] }[]
  >((result, item) => {
    let d = result.find(x => x.department === item.department);

    if (!d) {
      d = {
        department: item.department,
        total: 0,
        categories: []
      };
      result.push(d);
    }

    d.total += Number(item.total);
    d.categories.push(item);

    return result;
  }, []);

  const maxTotal = Math.max(1, ...departmentsReport.map(d => d.total));
    // Chart colors
  const chartColors = ['#f59e0b', '#06b6d4', '#8b5cf6', '#10b981', '#ef4444'];

  // Complaint status chart data
  const statusChartData = [
    { name: 'Pending', value: pending },
    { name: 'Assigned', value: assigned },
    { name: 'In Progress', value: inProgress },
    { name: 'Pending Verification', value: pendingVerification },
    { name: 'Resolved', value: resolved }
  ].filter(item => item.value > 0);

  // Department chart data
  const departmentChartData = departmentsReport.map(d => ({
    department: d.department,
    complaints: d.total
  }));

  const navItems: { id: Tab; label: string; icon: string }[] = [
    { id: 'dashboard', label: 'Dashboard', icon: '▦' },
    { id: 'departments', label: 'Departments', icon: '▤' },
    { id: 'categories', label: 'Categories', icon: '▧' },
    { id: 'workers', label: 'Workers', icon: '♙' },
    { id: 'complaints', label: 'Complaints', icon: '◉' },
    { id: 'reports', label: 'Reports', icon: '▥' },
    { id: 'database', label: 'Database Management', icon: '▣' }
  ];

  return (
    <div className={`admin-dashboard ${darkMode ? 'admin-dark' : 'admin-light'}`}>

      {/* SIDEBAR */}
      <aside className={`admin-sidebar ${sidebarOpen ? 'sidebar-open' : ''}`}>
        <div className="admin-brand">
          <span className="admin-brand-icon">💧</span>
          <div>
            <h2>JalSankalp</h2>
            <small>WATER COMMAND CENTER</small>
          </div>
        </div>

        <p className="admin-nav-heading">MAIN MENU</p>

        <div className="admin-nav-items">
          {navItems.map(item => (
            <button
              key={item.id}
              type="button"
              className={tab === item.id ? 'admin-nav-active' : ''}
              onClick={() => {
                setTab(item.id);
                setError('');
                setMessage('');
                setSidebarOpen(false);
              }}
            >
              <span>{item.icon}</span>
              {item.label}
            </button>
          ))}
        </div>

        <div className="admin-sidebar-footer">
          <span>●</span> System Dashboard
        </div>
      </aside>

      {/* MAIN CONTENT */}
      <main className="admin-main">

        {/* TOP BAR */}
        <header className="admin-topbar">
          <div>
            <button
              type="button"
              className="admin-menu-toggle"
              onClick={() => setSidebarOpen(!sidebarOpen)}
              aria-label="Toggle sidebar"
            >
              ☰
            </button>

            <h1>JalSankalp Admin Dashboard</h1>
            <p>Manage departments, categories, complaints and workers.</p>
          </div>

          <div className="admin-topbar-actions">
            <button type="button" onClick={handleRefresh} disabled={refreshing}>
              {refreshing ? 'Refreshing...' : '↻ Refresh'}
            </button>

            <button
              type="button"
              onClick={() => setDarkMode(!darkMode)}
            >
              {darkMode ? '☀️ Light Mode' : '🌙 Dark Mode'}
            </button>
          </div>
        </header>

        {error && <p className="error">{error}</p>}
        {message && <p className="admin-message">{message}</p>}

        {/* DASHBOARD OVERVIEW */}
        {tab === 'dashboard' && (
          <>
            <h2>Dashboard Overview</h2>

            <div className="admin-stats-grid">
              {[
                ['Total Complaints', complaints.length],
                ['Pending', pending],
                ['Assigned', assigned],
                ['In Progress', inProgress],
                ['Pending Verification', pendingVerification],
                ['Resolved', resolved],
                ['Overdue', overdue],
                ['High Priority', highPriority],
                ['Medium Priority', mediumPriority],
                ['Low Priority', lowPriority],
                ['Workers', workers.length]
              ].map(([label, value]) => (
                <div className="panel admin-stat-card" key={String(label)}>
                  <h3>{label}</h3>
                  <h2>{value}</h2>
                </div>
              ))}
            </div>
            <section className="panel">
              <h2>Worker workload</h2>
              {workload.length ? <div className="table-wrap"><table><thead><tr><th>Worker</th><th>Departments</th><th>Active tasks</th><th>Completed</th></tr></thead><tbody>{workload.map(w => <tr key={w.id}><td>{w.full_name}</td><td>{w.departments || 'Unassigned'}</td><td>{w.pending_tasks}</td><td>{w.completed_tasks}</td></tr>)}</tbody></table></div> : <p>No workers created yet.</p>}
            </section>
            {/* INTERACTIVE COMPLAINT STATUS CHART */}
            <div className="panel admin-chart-panel">
              <h2>Complaint Status Overview</h2>

              {statusChartData.length === 0 ? (
                <p>No complaint data available for the chart.</p>
              ) : (
                <div style={{ width: '100%', height: 320 }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={statusChartData}
                        dataKey="value"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        innerRadius={65}
                        outerRadius={105}
                        paddingAngle={4}
                        label
                      >
                        {statusChartData.map((entry, index) => (
                          <Cell
                            key={entry.name}
                            fill={chartColors[index % chartColors.length]}
                          />
                        ))}
                      </Pie>

                      <Tooltip />
                      <Legend />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>
            <h2>Department Distribution</h2>
            {/* INTERACTIVE DEPARTMENT BAR CHART */}
            <div className="panel admin-chart-panel">
              <h2>Department-wise Complaints</h2>

              {departmentChartData.length === 0 ? (
                <p>No department data available for the chart.</p>
              ) : (
                <div style={{ width: '100%', height: 350 }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={departmentChartData}
                      margin={{
                        top: 20,
                        right: 20,
                        left: 0,
                        bottom: 50
                      }}
                    >
                      <CartesianGrid
                        strokeDasharray="3 3"
                        stroke={darkMode ? '#29475a' : '#d5e8ed'}
                      />

                      <XAxis
                        dataKey="department"
                        angle={-20}
                        textAnchor="end"
                        interval={0}
                        height={70}
                        tick={{ fill: darkMode ? '#c5d8e2' : '#34566a', fontSize: 11 }}
                      />

                      <YAxis
                        allowDecimals={false}
                        tick={{ fill: darkMode ? '#c5d8e2' : '#34566a' }}
                      />

                      <Tooltip />
                      <Legend />

                      <Bar
                        dataKey="complaints"
                        name="Total Complaints"
                        fill="#14b8a6"
                        radius={[6, 6, 0, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>
            {departmentsReport.length === 0 && (
              <div className="panel">
                No department statistics available yet.
              </div>
            )}

            {departmentsReport.map(d => (
              <div className="panel" key={d.department}>
                <h3>{d.department}</h3>
                <p><b>Total complaints: {d.total}</b></p>

                <div className="admin-progress-track">
                  <div
                    className="admin-progress-fill"
                    style={{
                      width: `${(d.total / maxTotal) * 100}%`
                    }}
                  />
                </div>

                {d.categories.map(c => (
                  <p key={c.category}>
                    {c.category}: <b>{c.total}</b>
                  </p>
                ))}
              </div>
            ))}
          </>
        )}

        {/* DEPARTMENT MANAGEMENT */}
        {tab === 'departments' && (
          <>
            <h2>Manage Departments</h2>

            <form className="panel" onSubmit={saveDepartment}>
              <h3>{editingDepartment ? 'Edit Department' : 'Add Department'}</h3>

              <label>
                Department Name
                <input
                  value={departmentName}
                  onChange={e => setDepartmentName(e.target.value)}
                  placeholder="Enter department name"
                  required
                />
              </label>

              <label>
                Description
                <textarea
                  value={departmentDescription}
                  onChange={e => setDepartmentDescription(e.target.value)}
                  placeholder="Enter department description"
                />
              </label>

              <button disabled={busy}>
                {busy
                  ? 'Saving...'
                  : editingDepartment
                    ? 'Update Department'
                    : 'Add Department'}
              </button>

              {editingDepartment && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingDepartment(null);
                    setDepartmentName('');
                    setDepartmentDescription('');
                  }}
                >
                  Cancel Edit
                </button>
              )}
            </form>

            <h3>Existing Departments ({departments.length})</h3>

            {departments.map(d => (
              <div className="panel" key={d.id}>
                <h3>{d.name}</h3>
                <p>{d.description}</p>
                <p>Categories: {d.category_count ?? 0}</p>

                <button type="button" onClick={() => editDepartment(d)}>
                  Edit
                </button>

                <button type="button" onClick={() => deleteDepartment(d.id)}>
                  Delete
                </button>
              </div>
            ))}
          </>
        )}

        {/* CATEGORY MANAGEMENT */}
        {tab === 'categories' && (
          <>
            <h2>Manage Categories</h2>

            <form className="panel" onSubmit={saveCategory}>
              <h3>{editingCategory ? 'Edit Category' : 'Add Category'}</h3>

              <label>
                Category Name
                <input
                  value={categoryName}
                  onChange={e => setCategoryName(e.target.value)}
                  placeholder="Enter category name"
                  required
                />
              </label>

              <label>
                Select Department
                <select
                  value={categoryDepartment}
                  onChange={e => setCategoryDepartment(e.target.value)}
                  required
                >
                  <option value="">Select department</option>

                  {departments.map(d => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </label>

              <label>
                Description
                <textarea
                  value={categoryDescription}
                  onChange={e => setCategoryDescription(e.target.value)}
                  placeholder="Enter category description"
                />
              </label>

              <button disabled={busy}>
                {busy
                  ? 'Saving...'
                  : editingCategory
                    ? 'Update Category'
                    : 'Add Category'}
              </button>

              {editingCategory && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingCategory(null);
                    setCategoryName('');
                    setCategoryDescription('');
                    setCategoryDepartment('');
                  }}
                >
                  Cancel Edit
                </button>
              )}
            </form>

            <h3>Existing Categories ({categories.length})</h3>

            {categories.map(c => (
              <div className="panel" key={c.id}>
                <h3>{c.name}</h3>
                <p>Department: {c.department_name}</p>
                <p>{c.description}</p>

                <button type="button" onClick={() => editCategory(c)}>
                  Edit
                </button>

                <button type="button" onClick={() => deleteCategory(c.id)}>
                  Delete
                </button>
              </div>
            ))}
          </>
        )}

        {/* WORKER MANAGEMENT */}
        {tab === 'workers' && (
          <>
            <h2>Worker Management</h2>
            <form className="panel" onSubmit={createWorker}>
              <h3>Create Worker Account</h3>
              <label>Full Name<input value={workerName} onChange={e => setWorkerName(e.target.value)} required /></label>
              <label>Email<input type="email" value={workerEmail} onChange={e => setWorkerEmail(e.target.value)} required /></label>
              <label>Phone (10 digits)<input value={workerPhone} onChange={e => setWorkerPhone(e.target.value)} pattern="[0-9]{10}" maxLength={10} required /></label>
              <label>Temporary Password (minimum 8 characters)<input type="password" value={workerPassword} onChange={e => setWorkerPassword(e.target.value)} minLength={8} required /></label>
              <label>Departments (select at least one)</label>
              <div className="worker-department-options">
                {departments.map(d => <label key={d.id}>
                  <input type="checkbox" checked={workerDepartmentIds.includes(String(d.id))}
                    onChange={e => setWorkerDepartmentIds(prev => e.target.checked ? [...prev, String(d.id)] : prev.filter(id => id !== String(d.id)))} /> {d.name}
                </label>)}
                {!departments.length && <p className="error">No departments found. Create a department first, then refresh this page.</p>}
              </div>
              <button disabled={busy || !departments.length || !workerDepartmentIds.length}>
                {busy ? 'Creating...' : 'Create Worker'}
              </button>
            </form>
            <h3>Registered Workers ({workers.length})</h3>
            {workers.map(w => {
              const currentIds = String(w.department_ids || '')
                .split(',')
                .map(value => value.trim())
                .filter(Boolean);
              const selectedIds = workerDepartmentEdits[w.id] ?? currentIds;
              return (
                <div className="panel" key={w.id}>
                  <h3>{w.full_name}</h3>
                  <p>{w.email} · {w.phone}</p>
                  <p><b>Departments:</b> {w.departments || 'Not assigned'}</p>
                  <label>Manage worker departments</label>
                  <div className="worker-department-options">
                    {departments.map(d => (
                      <label key={d.id}>
                        <input
                          type="checkbox"
                          checked={selectedIds.includes(String(d.id))}
                          onChange={e => setWorkerDepartmentEdits(prev => ({
                            ...prev,
                            [w.id]: e.target.checked
                              ? [...selectedIds, String(d.id)]
                              : selectedIds.filter(id => id !== String(d.id))
                          }))}
                        />
                        {d.name}
                      </label>
                    ))}
                  </div>
                  <button
                    type="button"
                    disabled={busy || !selectedIds.length || selectedIds.join(',') === currentIds.join(',')}
                    onClick={() => saveWorkerDepartments(w)}
                  >
                    Save Departments
                  </button>
                </div>
              );
            })}
            {!workers.length && <p>No worker accounts yet. Create the first worker above.</p>}
          </>
        )}

        {/* COMPLAINT MANAGEMENT */}
        {tab === 'complaints' && (
          <>
            <h2>Complaint Management</h2>

            <div className="panel">
              <label>
                Filter by Department
                <select
                  value={filterDepartment}
                  onChange={e => setFilterDepartment(e.target.value)}
                >
                  <option value="All">All Departments</option>

                  {departments.map(d => (
                    <option key={d.id} value={d.name}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </label>

              <label>
                Filter by Status
                <select
                  value={filterStatus}
                  onChange={e => setFilterStatus(e.target.value)}
                >
                  <option>All</option>
                  <option>Pending</option>
                  <option>Assigned</option>
                  <option>In Progress</option>
                  <option>Pending Verification</option>
                  <option>Resolved</option>
                  <option>Rejected</option>
                </select>
              </label>

              <label>
                Filter by Priority
                <select value={filterPriority} onChange={e => setFilterPriority(e.target.value)}>
                  <option value="All">All Priorities</option>
                  <option value="High">High</option>
                  <option value="Medium">Medium</option>
                  <option value="Low">Low</option>
                </select>
              </label>

              <label>
                Search Complaints
                <input
                  type="text"
                  value={searchTerm}
                  onChange={e => setSearchTerm(e.target.value)}
                  placeholder="Search by ID, citizen, category or address..."
                />
              </label>
            </div>

            {!workers.length && (
              <p>No workers found. Add worker accounts before assigning complaints.</p>
            )}

            {filteredComplaints.map(c => (
              <div className="panel" key={c.id}>
                <h3>#{c.id} - {c.title}</h3>

                <p><b>Citizen:</b> {c.citizen_name}</p>
                <p><b>Phone:</b> {c.citizen_phone}</p>
                <p><b>Department:</b> {getDepartment(c.category)}</p>
                <p><b>Category:</b> {c.category}</p>
                <p><b>Description:</b> {c.description}</p>
                <p><b>Address:</b> {c.address}</p>
                <p><b>Status:</b> {c.status}</p>
                <p><b>AI Severity:</b> {c.severity || 'Not analysed'}</p>

                {c.suggested_action && (
                  <p><b>AI Suggestion:</b> {c.suggested_action}</p>
                )}

                {c.image && (
                  <img
                    src={fileUrl(c.image)}
                    alt={c.title}
                    style={{
                      maxWidth: '100%',
                      maxHeight: '300px',
                      objectFit: 'contain'
                    }}
                  />
                )}

                {Number.isFinite(Number(c.latitude)) &&
                  Number.isFinite(Number(c.longitude)) && (
                    <p>
                      <a
                        href={`https://www.google.com/maps?q=${c.latitude},${c.longitude}`}
                        target="_blank"
                        rel="noreferrer"
                      >
                        View Complaint Location on Map
                      </a>
                    </p>
                  )}

                <label>Assign Worker:</label>

                <select
                  value={
                    selected[c.id] ||
                    c.assigned_worker_id?.toString() ||
                    ''
                  }
                  onChange={e =>
                    setSelected({
                      ...selected,
                      [c.id]: e.target.value
                    })
                  }
                >
                  <option value="">Select a worker</option>

                  {getEligibleWorkers(c.category).map(w => (
                    <option key={w.id} value={w.id}>
                      {w.full_name} ({w.departments || 'Department not set'})
                    </option>
                  ))}
                </select>

                <label>Priority
                  <select value={assignmentSettings[c.id]?.priority || c.priority || 'Medium'} onChange={e => setAssignmentSettings(prev => ({ ...prev, [c.id]: { priority: e.target.value, deadlineDays: prev[c.id]?.deadlineDays || c.deadline_days || 15 } }))}>
                    <option value="High">High</option><option value="Medium">Medium</option><option value="Low">Low</option>
                  </select>
                </label>
                <label>Deadline
                  <select value={assignmentSettings[c.id]?.deadlineDays || c.deadline_days || 15} onChange={e => setAssignmentSettings(prev => ({ ...prev, [c.id]: { priority: prev[c.id]?.priority || c.priority || 'Medium', deadlineDays: Number(e.target.value) } }))}>
                    <option value={15}>15 days</option><option value={21}>21 days</option>
                  </select>
                </label>
                {c.deadline_at && <p><b>Due:</b> {new Date(c.deadline_at).toLocaleString('en-IN')} ({c.deadline_days || '—'} days)</p>}
                {c.worker_name && <p><b>Assigned worker:</b> {c.worker_name}</p>}
                {c.worker_is_sharing && c.worker_latitude != null && c.worker_longitude != null && <p><a href={`https://www.google.com/maps?q=${c.worker_latitude},${c.worker_longitude}`} target="_blank" rel="noreferrer">View worker live location</a>{c.worker_location_updated_at ? ` · Updated ${new Date(c.worker_location_updated_at).toLocaleTimeString('en-IN')}` : ''}</p>}
                {c.resolution_image && <div><p><b>Worker resolution proof:</b></p><img src={fileUrl(c.resolution_image)} alt={`Resolution proof for complaint ${c.id}`} style={{ maxWidth: '100%', maxHeight: 280, objectFit: 'contain' }} /><p><b>Worker remarks:</b> {c.completion_remarks || 'No remarks provided.'}</p></div>}
                {c.rejection_remarks && <p className="error"><b>Previous rejection:</b> {c.rejection_remarks}</p>}
                {c.verified_at && <p><b>Verified at:</b> {new Date(c.verified_at).toLocaleString('en-IN')}</p>}
                {c.status === 'Pending Verification' && <div className="proof-actions"><button type="button" onClick={() => verifyProof(c.id)}>Approve & Resolve</button><button type="button" onClick={() => rejectProof(c.id)}>Reject Proof</button></div>}

                {!getEligibleWorkers(c.category).length && categories.some(cat => cat.name === c.category) && (
                  <p className="error">
                    No worker is assigned to the {getDepartment(c.category)} department. Create a worker or update an existing worker's department in the Workers tab.
                  </p>
                )}
                <button
                  type="button"
                  onClick={() => assign(c.id)}
                  disabled={!getEligibleWorkers(c.category).length || ['Resolved', 'Pending Verification'].includes(c.status) || busyAssignmentId === c.id}
                >
                  {busyAssignmentId === c.id ? 'Assigning...' : 'Assign Worker'}
                </button>
              </div>
            ))}

            {!filteredComplaints.length && (
              <p>No complaints match these filters.</p>
            )}
          </>
        )}

        {/* REPORTS */}
        {tab === 'reports' && (
          <>
            <h2>Department-wise Reports</h2>

            <p>Total complaints: <b>{complaints.length}</b></p>

            {departmentsReport.map(d => (
              <div className="panel" key={d.department}>
                <h3>{d.department}</h3>
                <h2>{d.total} complaints</h2>

                {d.categories.map(c => (
                  <p key={c.category}>
                    {c.category}: <b>{c.total}</b>
                  </p>
                ))}
              </div>
            ))}

            <h2>Status-wise Reports</h2>

            {[
              ['Pending', pending],
              ['Assigned', assigned],
              ['In Progress', inProgress],
              ['Resolved', resolved]
            ].map(([name, total]) => (
              <div className="panel" key={String(name)}>
                <b>{name}</b>
                <h2>{total}</h2>
              </div>
            ))}

            <h2>Category-wise Reports</h2>

            {categories.map(c => (
              <div className="panel" key={c.id}>
                <b>{c.name}</b>
                <p>Department: {c.department_name}</p>
                <p>
                  Complaints:{' '}
                  {complaints.filter(item => item.category === c.name).length}
                </p>
              </div>
            ))}
          </>
        )}

        {tab === 'database' && (
          <section className="db-monitor">
            <h2>Database Management</h2>
            <p>Read-only view of the MySQL database connected to JalSankalp. Only administrators can access this section.</p>
            <div className="panel">
              <h3>Database connection</h3>
              <p><b>Status:</b> <span className={dbOverview.connected ? 'db-online' : 'db-offline'}>{dbOverview.connected ? 'Connected' : 'Not connected / unavailable'}</span></p>
              <p><b>Database:</b> {dbOverview.database || '—'}</p>
              <p><b>Server time:</b> {dbOverview.server_time ? new Date(dbOverview.server_time).toLocaleString() : '—'}</p>
              <button type="button" disabled={dbLoading} onClick={async () => { await loadDatabaseOverview(); await loadDatabaseRows(); }}>{dbLoading ? 'Refreshing…' : '↻ Refresh database'}</button>
            </div>
            {dbError && <p className="error">{dbError}</p>}
            <h3>Database tables</h3>
            <div className="admin-stats-grid">
              {dbOverview.tables.map(t => <button type="button" className="admin-stat-card db-table-card" key={t.name} onClick={() => { setDbTable(t.name); setDbSearch(''); loadDatabaseRows(t.name, ''); }}><span>{t.name}</span><strong>{t.count}</strong><small>records · View records</small></button>)}
            </div>
            <div className="panel">
              <div className="db-toolbar">
                <label>Choose table <select value={dbTable} onChange={e => setDbTable(e.target.value)}>{dbOverview.tables.map(t => <option key={t.name} value={t.name}>{t.name}</option>)}</select></label>
                <label>Search records <input value={dbSearch} onChange={e => setDbSearch(e.target.value)} placeholder="Search text in this table" /></label>
                <button type="button" disabled={dbLoading} onClick={() => loadDatabaseRows(dbTable, dbSearch)}>Search</button>
              </div>
              <p>Showing up to 50 records · Matching records: <b>{dbTotal}</b></p>
              <div className="db-table-wrap">
                <table className="db-record-table"><thead><tr>{dbColumns.map(c => <th key={c}>{c}</th>)}</tr></thead><tbody>
                  {dbRows.map((row, i) => <tr key={String(row.id ?? i)}>{dbColumns.map(c => <td key={c}>{row[c] === null || row[c] === undefined ? '—' : typeof row[c] === 'object' ? JSON.stringify(row[c]) : String(row[c])}</td>)}</tr>)}
                  {!dbRows.length && <tr><td colSpan={Math.max(1, dbColumns.length)}>{dbLoading ? 'Loading records…' : 'No records found.'}</td></tr>}
                </tbody></table>
              </div>
              <small>For safety, this page does not expose passwords or provide direct SQL / delete operations.</small>
            </div>
          </section>
        )}

      </main>
    </div>
  );
}
