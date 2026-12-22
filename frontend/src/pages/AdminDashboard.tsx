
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
};

type Worker = {
  id: number;
  full_name: string;
  email: string;
  phone?: string;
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
  | 'complaints'
  | 'reports';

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

  const [selected, setSelected] = useState<Record<number, string>>({});
  const [filterStatus, setFilterStatus] = useState('All');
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
  const [refreshing, setRefreshing] = useState(false);

  // Load dashboard data
  const loadData = async () => {
    try {
      const [c, w, d, cat, stats] = await Promise.all([
        api.get('/admin/complaints'),
        api.get('/admin/workers'),
        api.get('/admin/departments'),
        api.get('/admin/categories'),
        api.get('/admin/department-stats')
      ]);

      setComplaints(c.data);
      setWorkers(w.data);
      setDepartments(d.data);
      setCategories(cat.data);
      setDepartmentStats(stats.data);
      setError('');
    } catch (e) {
      setError(errorText(e));
    }
  };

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
      await api.put(`/admin/complaints/${complaintId}/assign`, {
        workerId: Number(workerId)
      });

      notify(`Worker assigned to complaint #${complaintId}.`);
      await loadData();
    } catch (e) {
      setError(errorText(e));
    }
  };

  // Map complaint category to department
  const getDepartment = (category: string) => {
    return categories.find(c => c.name === category)?.department_name
      || 'General Administration';
  };

  // Filter complaints
  const filteredComplaints = complaints.filter(c => {
    const statusMatch =
      filterStatus === 'All' || c.status === filterStatus;

    const departmentMatch =
      filterDepartment === 'All' ||
      getDepartment(c.category) === filterDepartment;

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

    return statusMatch && departmentMatch && searchMatch;
  });

  // Complaint totals
  const pending = complaints.filter(c => c.status === 'Pending').length;
  const assigned = complaints.filter(c => c.status === 'Assigned').length;
  const inProgress = complaints.filter(c => c.status === 'In Progress').length;
  const resolved = complaints.filter(c => c.status === 'Resolved').length;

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
    { id: 'complaints', label: 'Complaints', icon: '◉' },
    { id: 'reports', label: 'Reports', icon: '▥' }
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
                ['Resolved', resolved],
                ['Workers', workers.length]
              ].map(([label, value]) => (
                <div className="panel admin-stat-card" key={String(label)}>
                  <h3>{label}</h3>
                  <h2>{value}</h2>
                </div>
              ))}
            </div>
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
                  <option>Resolved</option>
                  <option>Rejected</option>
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

                  {workers.map(w => (
                    <option key={w.id} value={w.id}>
                      {w.full_name} ({w.email})
                    </option>
                  ))}
                </select>

                <button
                  type="button"
                  onClick={() => assign(c.id)}
                  disabled={!workers.length}
                >
                  Assign Worker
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

      </main>
    </div>
  );
}
