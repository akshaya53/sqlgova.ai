import initSqlJs, { Database, SqlJsStatic } from 'sql.js';

export interface TableColumn {
  name: string;
  type: string;
  notnull: boolean;
  pk: boolean;
}

export interface TableSchema {
  name: string;
  rowCount: number;
  columns: TableColumn[];
}

export interface ConnectionProfile {
  id: string;
  name: string;
  dialect: string;
  version: string;
  host: string;
  port: number;
  latencyMs: number;
  status: 'connected' | 'standby';
  description: string;
  tableCount: number;
}

export interface QueryHistoryItem {
  id: string;
  question: string;
  sql: string;
  executedAt: string;
  status: 'success' | 'failed';
  durationMs: number;
  rowCount: number;
  errorMessage?: string;
  databaseId: string;
  databaseName: string;
  queryType: string;
  tablesUsed: string[];
  bookmarked: boolean;
  explanation?: string;
}

export interface SavedQueryItem {
  id: string;
  title: string;
  question: string;
  sql: string;
  databaseName: string;
  tags: string[];
  createdAt: string;
  lastRunAt?: string;
}

export interface AgentSettings {
  readOnlyMode: boolean;
  autoExecuteSql: boolean;
  maxResultRows: number;
}

let SQL: SqlJsStatic | null = null;
const databases = new Map<string, Database>();

const connections: ConnectionProfile[] = [
  {
    id: 'company_analytics_db',
    name: 'company_analytics_db',
    dialect: 'MySQL',
    version: '8.0',
    host: 'db-prod.internal',
    port: 3306,
    latencyMs: 11,
    status: 'connected',
    description: 'Primary MySQL 8.0 instance',
    tableCount: 14,
  },
  {
    id: 'university_sandbox_db',
    name: 'university_sandbox_db',
    dialect: 'PostgreSQL',
    version: '16.2',
    host: 'sandbox-eu.internal',
    port: 5432,
    latencyMs: 18,
    status: 'standby',
    description: 'Academic & course analytics replica',
    tableCount: 4,
  },
];

let activeConnectionId = 'company_analytics_db';

const settings: AgentSettings = {
  readOnlyMode: true,
  autoExecuteSql: true,
  maxResultRows: 250,
};

// Baseline counts match the initial telemetry snapshot while dynamically updating with live queries
const BASELINE_TOTAL_QUERIES = 1428;
const BASELINE_SUCCESS_QUERIES = 1364;
const BASELINE_FAILED_QUERIES = 64;

const SEEDED_HISTORY_COUNT = 12;
const SEEDED_SUCCESS_COUNT = 10;
const SEEDED_FAILED_COUNT = 2;

const queryHistory: QueryHistoryItem[] = [
  {
    id: 'q-1012',
    question: 'Find the top 5 highest-paid employees.',
    sql: 'SELECT emp_id, full_name, salary FROM employees ORDER BY salary DESC LIMIT 5;',
    executedAt: '2026-12-08 14:22:09',
    status: 'success',
    durationMs: 9,
    rowCount: 5,
    databaseId: 'company_analytics_db',
    databaseName: 'company_analytics_db',
    queryType: 'SELECT',
    tablesUsed: ['employees'],
    bookmarked: true,
    explanation: 'Returns the five employees with the highest annual salaries sorted in descending order.',
  },
  {
    id: 'q-1011',
    question: 'Show employees grouped by department.',
    sql: 'SELECT department, COUNT(*) AS headcount FROM employees GROUP BY department;',
    executedAt: '2026-12-08 14:15:41',
    status: 'success',
    durationMs: 12,
    rowCount: 6,
    databaseId: 'company_analytics_db',
    databaseName: 'company_analytics_db',
    queryType: 'AGGREGATE',
    tablesUsed: ['employees'],
    bookmarked: true,
    explanation: 'Aggregates total employee headcount per department.',
  },
  {
    id: 'q-1010',
    question: 'List unpaid invoices from Q5 2026.',
    sql: "SELECT * FROM invoices WHERE quarter = 'Q5' AND status = 'UNPAID';",
    executedAt: '2026-12-08 13:58:12',
    status: 'failed',
    durationMs: 4,
    rowCount: 0,
    errorMessage: "Invalid fiscal quarter 'Q5': expected Q1–Q4 in invoices.quarter constraint.",
    databaseId: 'company_analytics_db',
    databaseName: 'company_analytics_db',
    queryType: 'FILTER',
    tablesUsed: ['invoices'],
    bookmarked: false,
    explanation: 'Attempted to filter unpaid invoices for a non-existent Q5 fiscal quarter.',
  },
  {
    id: 'q-1009',
    question: 'Show all students.',
    sql: 'SELECT student_id, full_name, major, gpa, graduation_year FROM students ORDER BY gpa DESC;',
    executedAt: '2026-12-08 13:41:05',
    status: 'success',
    durationMs: 8,
    rowCount: 10,
    databaseId: 'company_analytics_db',
    databaseName: 'company_analytics_db',
    queryType: 'SELECT',
    tablesUsed: ['students'],
    bookmarked: false,
    explanation: 'Lists enrolled students ordered by cumulative GPA.',
  },
  {
    id: 'q-1008',
    question: 'Count total customers.',
    sql: 'SELECT COUNT(*) AS total_customers FROM customers;',
    executedAt: '2026-12-08 12:19:33',
    status: 'success',
    durationMs: 6,
    rowCount: 1,
    databaseId: 'company_analytics_db',
    databaseName: 'company_analytics_db',
    queryType: 'AGGREGATE',
    tablesUsed: ['customers'],
    bookmarked: false,
    explanation: 'Counts all customer accounts currently in the customers table.',
  },
  {
    id: 'q-1007',
    question: 'Compare revenue by customer tier.',
    sql: 'SELECT c.tier, COUNT(o.order_id) AS orders, ROUND(SUM(o.total_amount), 2) AS total_revenue FROM customers c JOIN orders o ON c.customer_id = o.customer_id GROUP BY c.tier ORDER BY total_revenue DESC;',
    executedAt: '2026-12-08 11:44:18',
    status: 'success',
    durationMs: 17,
    rowCount: 3,
    databaseId: 'company_analytics_db',
    databaseName: 'company_analytics_db',
    queryType: 'JOIN',
    tablesUsed: ['customers', 'orders'],
    bookmarked: true,
    explanation: 'Joins customers and orders to compute order volume and revenue across account tiers.',
  },
  {
    id: 'q-1006',
    question: 'Which products have fewer than 30 units in stock?',
    sql: 'SELECT sku, product_name, stock_qty, unit_price FROM products WHERE stock_qty < 30 ORDER BY stock_qty ASC;',
    executedAt: '2026-12-08 10:52:47',
    status: 'success',
    durationMs: 7,
    rowCount: 4,
    databaseId: 'company_analytics_db',
    databaseName: 'company_analytics_db',
    queryType: 'FILTER',
    tablesUsed: ['products'],
    bookmarked: false,
    explanation: 'Finds low-inventory products requiring restocking.',
  },
  {
    id: 'q-1005',
    question: 'Average salary and budget utilization by department.',
    sql: 'SELECT d.dept_name, d.budget, COUNT(e.emp_id) AS staff_count, ROUND(AVG(e.salary), 2) AS avg_salary FROM departments d LEFT JOIN employees e ON d.dept_name = e.department GROUP BY d.dept_id;',
    executedAt: '2026-12-08 09:30:11',
    status: 'success',
    durationMs: 15,
    rowCount: 6,
    databaseId: 'company_analytics_db',
    databaseName: 'company_analytics_db',
    queryType: 'JOIN',
    tablesUsed: ['departments', 'employees'],
    bookmarked: false,
    explanation: 'Joins departments with employees to compare department budgets against average compensation.',
  },
  {
    id: 'q-1004',
    question: 'Show overdue unpaid invoices with customer names.',
    sql: "SELECT i.invoice_id, c.company_name, i.quarter, i.amount, i.due_date FROM invoices i JOIN customers c ON i.customer_id = c.customer_id WHERE i.status = 'UNPAID' ORDER BY i.amount DESC;",
    executedAt: '2026-12-07 17:18:02',
    status: 'success',
    durationMs: 14,
    rowCount: 4,
    databaseId: 'company_analytics_db',
    databaseName: 'company_analytics_db',
    queryType: 'JOIN',
    tablesUsed: ['invoices', 'customers'],
    bookmarked: true,
    explanation: 'Lists all unpaid invoices joined with the corresponding customer company name.',
  },
  {
    id: 'q-1003',
    question: 'Select quarterly profit margin from non_existent_ledger.',
    sql: 'SELECT quarter, net_margin FROM non_existent_ledger;',
    executedAt: '2026-12-07 16:04:55',
    status: 'failed',
    durationMs: 3,
    rowCount: 0,
    errorMessage: 'no such table: non_existent_ledger',
    databaseId: 'company_analytics_db',
    databaseName: 'company_analytics_db',
    queryType: 'SELECT',
    tablesUsed: ['non_existent_ledger'],
    bookmarked: false,
    explanation: 'Referenced a table name that does not exist in company_analytics_db.',
  },
  {
    id: 'q-1002',
    question: 'List active engineering projects and their leads.',
    sql: "SELECT p.project_name, e.full_name AS lead_name, p.budget, p.deadline FROM projects p JOIN employees e ON p.lead_emp_id = e.emp_id WHERE p.status = 'ACTIVE' ORDER BY p.deadline ASC;",
    executedAt: '2026-12-07 14:50:29',
    status: 'success',
    durationMs: 11,
    rowCount: 4,
    databaseId: 'company_analytics_db',
    databaseName: 'company_analytics_db',
    queryType: 'JOIN',
    tablesUsed: ['projects', 'employees'],
    bookmarked: false,
    explanation: 'Fetches active projects paired with their lead employee and target deadline.',
  },
  {
    id: 'q-1001',
    question: 'Top 3 best-selling products by revenue.',
    sql: 'SELECT pr.product_name, SUM(oi.quantity) AS units_sold, ROUND(SUM(oi.quantity * oi.unit_price), 2) AS revenue FROM order_items oi JOIN products pr ON oi.product_id = pr.product_id GROUP BY pr.product_id ORDER BY revenue DESC LIMIT 3;',
    executedAt: '2026-12-07 11:12:40',
    status: 'success',
    durationMs: 13,
    rowCount: 3,
    databaseId: 'company_analytics_db',
    databaseName: 'company_analytics_db',
    queryType: 'JOIN',
    tablesUsed: ['order_items', 'products'],
    bookmarked: false,
    explanation: 'Ranks products by total generated revenue across all order line items.',
  },
];

const savedQueries: SavedQueryItem[] = [
  {
    id: 'sq-1',
    title: 'Executive Compensation Top 5',
    question: 'Find the top 5 highest-paid employees.',
    sql: 'SELECT emp_id, full_name, salary FROM employees ORDER BY salary DESC LIMIT 5;',
    databaseName: 'company_analytics_db',
    tags: ['HR', 'Compensation'],
    createdAt: '2026-12-08 14:22:09',
    lastRunAt: '2026-12-08 14:22:09',
  },
  {
    id: 'sq-2',
    title: 'Department Headcount Breakdown',
    question: 'Show employees grouped by department.',
    sql: 'SELECT department, COUNT(*) AS headcount FROM employees GROUP BY department;',
    databaseName: 'company_analytics_db',
    tags: ['HR', 'Headcount'],
    createdAt: '2026-12-08 14:15:41',
    lastRunAt: '2026-12-08 14:15:41',
  },
  {
    id: 'sq-3',
    title: 'Customer Tier Revenue Rollup',
    question: 'Compare revenue by customer tier.',
    sql: 'SELECT c.tier, COUNT(o.order_id) AS orders, ROUND(SUM(o.total_amount), 2) AS total_revenue FROM customers c JOIN orders o ON c.customer_id = o.customer_id GROUP BY c.tier ORDER BY total_revenue DESC;',
    databaseName: 'company_analytics_db',
    tags: ['Finance', 'Revenue'],
    createdAt: '2026-12-08 11:44:18',
    lastRunAt: '2026-12-08 11:44:18',
  },
  {
    id: 'sq-4',
    title: 'Open Unpaid Invoices',
    question: 'Show overdue unpaid invoices with customer names.',
    sql: "SELECT i.invoice_id, c.company_name, i.quarter, i.amount, i.due_date FROM invoices i JOIN customers c ON i.customer_id = c.customer_id WHERE i.status = 'UNPAID' ORDER BY i.amount DESC;",
    databaseName: 'company_analytics_db',
    tags: ['Billing', 'Receivables'],
    createdAt: '2026-12-07 17:18:02',
    lastRunAt: '2026-12-07 17:18:02',
  },
];

function seedCompanyAnalyticsDb(db: Database) {
  db.run(`
    CREATE TABLE departments (
      dept_id INTEGER PRIMARY KEY,
      dept_name TEXT NOT NULL,
      location TEXT NOT NULL,
      budget REAL NOT NULL,
      manager_name TEXT NOT NULL
    );
    INSERT INTO departments VALUES
      (1, 'Engineering', 'San Francisco', 2400000, 'Ananya Rao'),
      (2, 'Data Science', 'New York', 1450000, 'Marcus Vance'),
      (3, 'Product', 'San Francisco', 980000, 'Elena Rostova'),
      (4, 'Sales', 'Chicago', 1600000, 'David Kim'),
      (5, 'Finance', 'New York', 750000, 'Priya Nair'),
      (6, 'Operations', 'Austin', 820000, 'Liam OConnor');

    CREATE TABLE employees (
      emp_id INTEGER PRIMARY KEY,
      full_name TEXT NOT NULL,
      email TEXT NOT NULL,
      department TEXT NOT NULL,
      role TEXT NOT NULL,
      salary REAL NOT NULL,
      hire_date TEXT NOT NULL,
      status TEXT NOT NULL
    );
    INSERT INTO employees VALUES
      (101, 'Ananya Rao', 'ananya.rao@company.io', 'Engineering', 'VP of Engineering', 235000, '2021-03-15', 'ACTIVE'),
      (102, 'Marcus Vance', 'marcus.vance@company.io', 'Data Science', 'Principal ML Architect', 218000, '2021-07-01', 'ACTIVE'),
      (103, 'Elena Rostova', 'elena.rostova@company.io', 'Product', 'Director of Product', 196000, '2022-01-10', 'ACTIVE'),
      (104, 'David Kim', 'david.kim@company.io', 'Sales', 'VP of Enterprise Sales', 192000, '2020-11-02', 'ACTIVE'),
      (105, 'Kiran Patel', 'kiran.patel@company.io', 'Engineering', 'Staff Systems Engineer', 184000, '2022-05-19', 'ACTIVE'),
      (106, 'Sofia Alvarez', 'sofia.alvarez@company.io', 'Data Science', 'Senior Data Engineer', 168000, '2023-02-14', 'ACTIVE'),
      (107, 'Priya Nair', 'priya.nair@company.io', 'Finance', 'Controller', 162000, '2021-09-08', 'ACTIVE'),
      (108, 'Noah Brooks', 'noah.brooks@company.io', 'Engineering', 'Senior Backend Engineer', 159000, '2023-06-21', 'ACTIVE'),
      (109, 'Chloe Bennett', 'chloe.bennett@company.io', 'Product', 'Senior Product Manager', 154000, '2023-08-03', 'ACTIVE'),
      (110, 'Liam OConnor', 'liam.oconnor@company.io', 'Operations', 'Head of Operations', 148000, '2022-04-11', 'ACTIVE'),
      (111, 'Hannah Cho', 'hannah.cho@company.io', 'Sales', 'Account Executive', 132000, '2024-01-15', 'ACTIVE'),
      (112, 'Arjun Verma', 'arjun.verma@company.io', 'Engineering', 'Software Engineer II', 138000, '2024-03-25', 'ACTIVE');

    CREATE TABLE students (
      student_id INTEGER PRIMARY KEY,
      full_name TEXT NOT NULL,
      email TEXT NOT NULL,
      major TEXT NOT NULL,
      gpa REAL NOT NULL,
      graduation_year INTEGER NOT NULL,
      enrolled_at TEXT NOT NULL
    );
    INSERT INTO students VALUES
      (1, 'Rohan Mehta', 'rohan@cs-project.edu', 'Computer Science', 3.92, 2027, '2023-09-01'),
      (2, 'Maya Lin', 'maya.lin@cs-project.edu', 'Data Science', 3.96, 2027, '2023-09-01'),
      (3, 'Lucas Fernandez', 'lucas.f@cs-project.edu', 'Software Engineering', 3.74, 2026, '2022-09-01'),
      (4, 'Aisha Mohammed', 'aisha.m@cs-project.edu', 'Computer Science', 3.88, 2027, '2023-09-01'),
      (5, 'Ethan Park', 'ethan.p@cs-project.edu', 'Applied Mathematics', 3.65, 2026, '2022-09-01'),
      (6, 'Nadia Kowalski', 'nadia.k@cs-project.edu', 'Data Science', 3.91, 2028, '2024-09-01'),
      (7, 'Siddharth Iyer', 'sid.iyer@cs-project.edu', 'Artificial Intelligence', 3.85, 2027, '2023-09-01'),
      (8, 'Grace Chen', 'grace.chen@cs-project.edu', 'Computer Science', 3.79, 2028, '2024-09-01'),
      (9, 'Omar Hassan', 'omar.h@cs-project.edu', 'Information Systems', 3.58, 2026, '2022-09-01'),
      (10, 'Clara Jensen', 'clara.j@cs-project.edu', 'Software Engineering', 3.82, 2027, '2023-09-01');

    CREATE TABLE courses (
      course_id INTEGER PRIMARY KEY,
      course_code TEXT NOT NULL,
      title TEXT NOT NULL,
      department TEXT NOT NULL,
      credits INTEGER NOT NULL,
      instructor TEXT NOT NULL
    );
    INSERT INTO courses VALUES
      (1, 'CS-301', 'Database Management Systems', 'Computer Science', 4, 'Dr. Alan Morales'),
      (2, 'DS-410', 'Distributed Data Pipelines', 'Data Science', 4, 'Prof. Rachel Zhou'),
      (3, 'CS-420', 'Natural Language Processing', 'Artificial Intelligence', 3, 'Dr. Viktor Novak'),
      (4, 'SE-315', 'Cloud Systems Architecture', 'Software Engineering', 3, 'Prof. Claire Dubois');

    CREATE TABLE enrollments (
      enrollment_id INTEGER PRIMARY KEY,
      student_id INTEGER NOT NULL,
      course_id INTEGER NOT NULL,
      semester TEXT NOT NULL,
      grade TEXT NOT NULL
    );
    INSERT INTO enrollments VALUES
      (1, 1, 1, 'Fall 2026', 'A'),
      (2, 1, 3, 'Fall 2026', 'A'),
      (3, 2, 1, 'Fall 2026', 'A'),
      (4, 2, 2, 'Fall 2026', 'A-'),
      (5, 3, 4, 'Fall 2026', 'B+'),
      (6, 4, 1, 'Fall 2026', 'A'),
      (7, 7, 3, 'Fall 2026', 'A-'),
      (8, 10, 4, 'Fall 2026', 'A');

    CREATE TABLE customers (
      customer_id INTEGER PRIMARY KEY,
      company_name TEXT NOT NULL,
      contact_name TEXT NOT NULL,
      email TEXT NOT NULL,
      country TEXT NOT NULL,
      tier TEXT NOT NULL,
      lifetime_value REAL NOT NULL,
      created_at TEXT NOT NULL
    );
    INSERT INTO customers VALUES
      (201, 'Northstar Logistics', 'Claire Vance', 'cvance@northstar.io', 'USA', 'Enterprise', 184500, '2024-02-14'),
      (202, 'Kestrel Biotech', 'Dr. Henrik Lind', 'hlind@kestrelbio.com', 'Germany', 'Enterprise', 142000, '2024-05-03'),
      (203, 'Meridian Retail', 'Samira Haddad', 'samira@meridianretail.co', 'UK', 'Growth', 68400, '2024-08-19'),
      (204, 'Boreal Energy', 'Jonas Berg', 'jberg@borealenergy.no', 'Norway', 'Enterprise', 215000, '2023-11-28'),
      (205, 'Verve Payments', 'Tessa Morales', 'tessa@vervepay.com', 'USA', 'Growth', 54200, '2025-01-09'),
      (206, 'Solstice Media', 'Kenji Takahashi', 'kenji@solsticemedia.jp', 'Japan', 'Starter', 18900, '2025-04-22'),
      (207, 'Atlas Freight', 'Nora Gallagher', 'nora@atlasfreight.ca', 'Canada', 'Growth', 76300, '2024-10-12'),
      (208, 'Cobalt Robotics', 'Dev Kapoor', 'dev@cobaltrobotics.ai', 'India', 'Enterprise', 164800, '2024-03-30');

    CREATE TABLE categories (
      category_id INTEGER PRIMARY KEY,
      category_name TEXT NOT NULL,
      description TEXT NOT NULL
    );
    INSERT INTO categories VALUES
      (1, 'Data Warehousing', 'Managed cloud storage and columnar query engines'),
      (2, 'Observability', 'Telemetry, log indexing, and query latency monitors'),
      (3, 'Security & Governance', 'Access control, encryption keys, and compliance packs');

    CREATE TABLE products (
      product_id INTEGER PRIMARY KEY,
      sku TEXT NOT NULL,
      product_name TEXT NOT NULL,
      category_id INTEGER NOT NULL,
      unit_price REAL NOT NULL,
      stock_qty INTEGER NOT NULL
    );
    INSERT INTO products VALUES
      (301, 'DW-ENT-01', 'Columnar Compute Node', 1, 2400.00, 48),
      (302, 'DW-PRO-02', 'Streaming Ingest Connector', 1, 850.00, 18),
      (303, 'OB-STD-03', 'Query Profiler License', 2, 620.00, 85),
      (304, 'OB-ENT-04', 'Distributed Trace Collector', 2, 1450.00, 12),
      (305, 'SG-PRO-05', 'Row-Level Audit Vault', 3, 1100.00, 24),
      (306, 'SG-ENT-06', 'Zero-Trust Key Appliance', 3, 3200.00, 9);

    CREATE TABLE orders (
      order_id INTEGER PRIMARY KEY,
      customer_id INTEGER NOT NULL,
      order_date TEXT NOT NULL,
      status TEXT NOT NULL,
      total_amount REAL NOT NULL
    );
    INSERT INTO orders VALUES
      (4001, 201, '2026-10-05', 'COMPLETED', 28400),
      (4002, 202, '2026-10-18', 'COMPLETED', 19600),
      (4003, 203, '2026-11-02', 'COMPLETED', 11200),
      (4004, 204, '2026-11-14', 'PENDING', 42000),
      (4005, 205, '2026-11-22', 'COMPLETED', 9400),
      (4006, 206, '2026-11-29', 'PENDING', 4950),
      (4007, 207, '2026-12-01', 'COMPLETED', 15800),
      (4008, 208, '2026-12-04', 'PENDING', 31200);

    CREATE TABLE order_items (
      item_id INTEGER PRIMARY KEY,
      order_id INTEGER NOT NULL,
      product_id INTEGER NOT NULL,
      quantity INTEGER NOT NULL,
      unit_price REAL NOT NULL
    );
    INSERT INTO order_items VALUES
      (1, 4001, 301, 8, 2400),
      (2, 4001, 305, 8, 1150),
      (3, 4002, 304, 10, 1450),
      (4, 4002, 302, 6, 850),
      (5, 4003, 303, 18, 622),
      (6, 4004, 306, 10, 3200),
      (7, 4004, 301, 4, 2500),
      (8, 4007, 302, 12, 850),
      (9, 4008, 301, 13, 2400);

    CREATE TABLE invoices (
      invoice_id INTEGER PRIMARY KEY,
      customer_id INTEGER NOT NULL,
      order_id INTEGER NOT NULL,
      quarter TEXT NOT NULL,
      amount REAL NOT NULL,
      status TEXT NOT NULL,
      due_date TEXT NOT NULL
    );
    INSERT INTO invoices VALUES
      (5001, 201, 4001, 'Q4', 28400, 'PAID', '2026-11-05'),
      (5002, 202, 4002, 'Q4', 19600, 'PAID', '2026-11-18'),
      (5003, 203, 4003, 'Q4', 11200, 'PAID', '2026-12-02'),
      (5004, 204, 4004, 'Q4', 42000, 'UNPAID', '2026-12-14'),
      (5005, 205, 4005, 'Q4', 9400, 'PAID', '2026-12-20'),
      (5006, 206, 4006, 'Q4', 4950, 'UNPAID', '2026-12-29'),
      (5007, 207, 4007, 'Q4', 15800, 'UNPAID', '2026-12-31'),
      (5008, 208, 4008, 'Q4', 31200, 'UNPAID', '2027-01-04');

    CREATE TABLE payments (
      payment_id INTEGER PRIMARY KEY,
      invoice_id INTEGER NOT NULL,
      paid_at TEXT NOT NULL,
      amount REAL NOT NULL,
      method TEXT NOT NULL
    );
    INSERT INTO payments VALUES
      (6001, 5001, '2026-10-28', 28400, 'ACH Wire'),
      (6002, 5002, '2026-11-12', 19600, 'SEPA Transfer'),
      (6003, 5003, '2026-11-29', 11200, 'Corporate Card'),
      (6004, 5005, '2026-12-03', 9400, 'ACH Wire');

    CREATE TABLE projects (
      project_id INTEGER PRIMARY KEY,
      project_name TEXT NOT NULL,
      dept_id INTEGER NOT NULL,
      lead_emp_id INTEGER NOT NULL,
      budget REAL NOT NULL,
      status TEXT NOT NULL,
      deadline TEXT NOT NULL
    );
    INSERT INTO projects VALUES
      (701, 'Query Planner v3', 1, 105, 420000, 'ACTIVE', '2027-02-15'),
      (702, 'NL-to-SQL Semantic Cache', 2, 102, 310000, 'ACTIVE', '2027-01-30'),
      (703, 'Zero-Downtime MySQL Sharding', 1, 108, 540000, 'ACTIVE', '2027-03-20'),
      (704, 'SOC2 Schema Governance', 5, 107, 190000, 'COMPLETED', '2026-11-15'),
      (705, 'Self-Serve BI Copilot', 3, 103, 275000, 'ACTIVE', '2027-04-01');

    CREATE TABLE audit_logs (
      log_id INTEGER PRIMARY KEY,
      actor TEXT NOT NULL,
      action TEXT NOT NULL,
      target_table TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    INSERT INTO audit_logs VALUES
      (8001, 'rohan@cs-project.edu', 'SELECT', 'employees', '2026-12-08 14:22:09'),
      (8002, 'rohan@cs-project.edu', 'SELECT', 'employees', '2026-12-08 14:15:41'),
      (8003, 'rohan@cs-project.edu', 'SELECT_FAILED', 'invoices', '2026-12-08 13:58:12'),
      (8004, 'ananya.rao@company.io', 'SCHEMA_INSPECT', 'projects', '2026-12-08 11:05:19');
  `);
}

function seedUniversitySandboxDb(db: Database) {
  db.run(`
    CREATE TABLE faculties (
      faculty_id INTEGER PRIMARY KEY,
      name TEXT NOT NULL,
      dean TEXT NOT NULL,
      building TEXT NOT NULL
    );
    INSERT INTO faculties VALUES
      (1, 'Computer & Information Sciences', 'Dr. Alan Morales', 'Turing Hall'),
      (2, 'Applied Sciences', 'Dr. Helena Novak', 'Curie Center');

    CREATE TABLE researchers (
      researcher_id INTEGER PRIMARY KEY,
      full_name TEXT NOT NULL,
      faculty_id INTEGER NOT NULL,
      specialty TEXT NOT NULL,
      grant_usd REAL NOT NULL
    );
    INSERT INTO researchers VALUES
      (1, 'Dr. Alan Morales', 1, 'Relational Query Optimization', 480000),
      (2, 'Prof. Rachel Zhou', 1, 'Streaming SQL Systems', 390000),
      (3, 'Rohan Mehta', 1, 'Natural Language Interfaces', 95000),
      (4, 'Dr. Helena Novak', 2, 'Computational Biology', 620000);

    CREATE TABLE publications (
      pub_id INTEGER PRIMARY KEY,
      title TEXT NOT NULL,
      researcher_id INTEGER NOT NULL,
      year INTEGER NOT NULL,
      citations INTEGER NOT NULL
    );
    INSERT INTO publications VALUES
      (1, 'Schema-Aware Semantic Parsing at Scale', 3, 2026, 42),
      (2, 'Adaptive Join Ordering for Cloud Warehouses', 1, 2025, 118),
      (3, 'Low-Latency Stream Materialization', 2, 2026, 67);

    CREATE TABLE labs (
      lab_id INTEGER PRIMARY KEY,
      lab_name TEXT NOT NULL,
      faculty_id INTEGER NOT NULL,
      workstations INTEGER NOT NULL
    );
    INSERT INTO labs VALUES
      (1, 'Data Systems Lab', 1, 36),
      (2, 'AI & NLP Studio', 1, 28),
      (3, 'BioCompute Cluster', 2, 20);
  `);
}

export async function ensureDatabasesReady(): Promise<void> {
  if (SQL && databases.size > 0) return;
  SQL = await initSqlJs();

  const companyDb = new SQL.Database();
  seedCompanyAnalyticsDb(companyDb);
  databases.set('company_analytics_db', companyDb);

  const universityDb = new SQL.Database();
  seedUniversitySandboxDb(universityDb);
  databases.set('university_sandbox_db', universityDb);
}

export function getActiveConnection(): ConnectionProfile {
  return connections.find((c) => c.id === activeConnectionId) || connections[0];
}

export function listConnections(): ConnectionProfile[] {
  return connections.map((c) => ({
    ...c,
    status: c.id === activeConnectionId ? 'connected' : 'standby',
  }));
}

export function switchConnection(id: string): ConnectionProfile {
  const found = connections.find((c) => c.id === id);
  if (!found) {
    throw new Error(`Connection profile "${id}" not found.`);
  }
  activeConnectionId = found.id;
  for (const conn of connections) {
    conn.status = conn.id === activeConnectionId ? 'connected' : 'standby';
  }
  return getActiveConnection();
}

export function addConnection(input: {
  name: string;
  dialect: string;
  version: string;
  host: string;
  port: number;
  description: string;
}): ConnectionProfile {
  if (!SQL) throw new Error('Database engine not initialized');
  const cleanId = input.name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, '_');
  if (!cleanId) throw new Error('Database name is required.');
  if (connections.some((c) => c.id === cleanId)) {
    throw new Error(`Connection "${cleanId}" already exists.`);
  }
  const db = new SQL.Database();
  db.run(`
    CREATE TABLE sample_records (
      id INTEGER PRIMARY KEY,
      label TEXT NOT NULL,
      category TEXT NOT NULL,
      metric_value REAL NOT NULL,
      recorded_at TEXT NOT NULL
    );
    INSERT INTO sample_records VALUES
      (1, 'Primary Node Throughput', 'Performance', 98.4, '2026-12-08 14:00:00'),
      (2, 'Replica Sync Lag', 'Replication', 12.1, '2026-12-08 14:05:00'),
      (3, 'Query Cache Hit Ratio', 'Memory', 94.7, '2026-12-08 14:10:00');
  `);
  databases.set(cleanId, db);

  const profile: ConnectionProfile = {
    id: cleanId,
    name: input.name.trim(),
    dialect: input.dialect.trim() || 'MySQL',
    version: input.version.trim() || '8.0',
    host: input.host.trim() || 'localhost',
    port: Number(input.port) || 3306,
    latencyMs: Math.floor(8 + Math.random() * 14),
    status: 'standby',
    description: input.description.trim() || 'Custom database connection',
    tableCount: 1,
  };
  connections.push(profile);
  return profile;
}

export function testConnectionLatency(id: string): ConnectionProfile {
  const found = connections.find((c) => c.id === id);
  if (!found) throw new Error(`Connection "${id}" not found.`);
  found.latencyMs = Math.floor(7 + Math.random() * 10);
  return { ...found };
}

export function getSchemaForDatabase(dbId = activeConnectionId): TableSchema[] {
  const db = databases.get(dbId);
  if (!db) throw new Error(`Database "${dbId}" is not loaded.`);

  const tablesRes = db.exec(
    "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name;"
  );
  const tableNames: string[] =
    tablesRes[0]?.values.map((row) => String(row[0])) || [];

  return tableNames.map((tableName) => {
    const infoRes = db.exec(`PRAGMA table_info("${tableName.replace(/"/g, '""')}");`);
    const columns: TableColumn[] = (infoRes[0]?.values || []).map((row) => ({
      name: String(row[1]),
      type: String(row[2] || 'TEXT'),
      notnull: Number(row[3]) === 1,
      pk: Number(row[5]) > 0,
    }));

    const countRes = db.exec(`SELECT COUNT(*) FROM "${tableName.replace(/"/g, '""')}";`);
    const rowCount = Number(countRes[0]?.values[0]?.[0] ?? 0);

    return { name: tableName, rowCount, columns };
  });
}

export function getSchemaPromptText(dbId = activeConnectionId): string {
  const schema = getSchemaForDatabase(dbId);
  return schema
    .map((t) => {
      const cols = t.columns
        .map((c) => `${c.name} ${c.type}${c.pk ? ' PRIMARY KEY' : ''}`)
        .join(', ');
      return `Table ${t.name} (${t.rowCount} rows): (${cols})`;
    })
    .join('\n');
}

export interface ExecutionResult {
  columns: string[];
  rows: Record<string, unknown>[];
  rowCount: number;
  durationMs: number;
  truncated: boolean;
}

export function isMutatingSql(sql: string): boolean {
  const cleaned = sql
    .replace(/--.*$/gm, '')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .trim()
    .toUpperCase();
  return /^(INSERT|UPDATE|DELETE|DROP|ALTER|CREATE|TRUNCATE|REPLACE|ATTACH|DETACH|PRAGMA\s+\w+\s*=)/.test(
    cleaned
  );
}

export function executeSqlQuery(params: {
  sql: string;
  question: string;
  queryType?: string;
  tablesUsed?: string[];
  explanation?: string;
  databaseId?: string;
}): { result?: ExecutionResult; historyItem: QueryHistoryItem; error?: string } {
  const dbId = params.databaseId || activeConnectionId;
  const db = databases.get(dbId);
  const conn = connections.find((c) => c.id === dbId) || getActiveConnection();

  if (!db) {
    throw new Error(`Database "${dbId}" is unavailable.`);
  }

  const start = performance.now();
  const timestamp = formatTimestamp(new Date());
  const sqlTrimmed = params.sql.trim();

  if (!sqlTrimmed) {
    const durationMs = Math.max(1, Math.round(performance.now() - start));
    const item = recordHistory({
      question: params.question,
      sql: sqlTrimmed,
      executedAt: timestamp,
      status: 'failed',
      durationMs,
      rowCount: 0,
      errorMessage: 'Empty SQL statement.',
      databaseId: conn.id,
      databaseName: conn.name,
      queryType: params.queryType || 'SELECT',
      tablesUsed: params.tablesUsed || [],
      explanation: params.explanation,
    });
    return { historyItem: item, error: item.errorMessage };
  }

  if (settings.readOnlyMode && isMutatingSql(sqlTrimmed)) {
    const durationMs = Math.max(2, Math.round(performance.now() - start));
    const item = recordHistory({
      question: params.question,
      sql: sqlTrimmed,
      executedAt: timestamp,
      status: 'failed',
      durationMs,
      rowCount: 0,
      errorMessage:
        'Blocked by Read-Only Safety Mode: mutating statements (INSERT/UPDATE/DELETE/DROP/ALTER) are disabled in Settings.',
      databaseId: conn.id,
      databaseName: conn.name,
      queryType: 'MUTATION',
      tablesUsed: params.tablesUsed || [],
      explanation: params.explanation,
    });
    return { historyItem: item, error: item.errorMessage };
  }

  try {
    const execResults = db.exec(sqlTrimmed);
    const durationMs = Math.max(2, Math.round(performance.now() - start));
    const firstSet = execResults[0];
    const columns = firstSet?.columns || [];
    const rawValues = firstSet?.values || [];
    const maxRows = settings.maxResultRows;
    const truncated = rawValues.length > maxRows;
    const sliced = truncated ? rawValues.slice(0, maxRows) : rawValues;

    const rows = sliced.map((vals) => {
      const record: Record<string, unknown> = {};
      columns.forEach((col, idx) => {
        record[col] = vals[idx];
      });
      return record;
    });

    const item = recordHistory({
      question: params.question,
      sql: sqlTrimmed,
      executedAt: timestamp,
      status: 'success',
      durationMs,
      rowCount: rawValues.length,
      databaseId: conn.id,
      databaseName: conn.name,
      queryType: params.queryType || inferQueryType(sqlTrimmed),
      tablesUsed: params.tablesUsed?.length ? params.tablesUsed : inferTablesUsed(sqlTrimmed, dbId),
      explanation: params.explanation,
    });

    return {
      result: {
        columns,
        rows,
        rowCount: rawValues.length,
        durationMs,
        truncated,
      },
      historyItem: item,
    };
  } catch (err) {
    const durationMs = Math.max(2, Math.round(performance.now() - start));
    const message = err instanceof Error ? err.message : 'SQL execution failed.';
    const item = recordHistory({
      question: params.question,
      sql: sqlTrimmed,
      executedAt: timestamp,
      status: 'failed',
      durationMs,
      rowCount: 0,
      errorMessage: message,
      databaseId: conn.id,
      databaseName: conn.name,
      queryType: params.queryType || inferQueryType(sqlTrimmed),
      tablesUsed: params.tablesUsed?.length ? params.tablesUsed : inferTablesUsed(sqlTrimmed, dbId),
      explanation: params.explanation,
    });
    return { historyItem: item, error: message };
  }
}

function recordHistory(input: Omit<QueryHistoryItem, 'id' | 'bookmarked'>): QueryHistoryItem {
  const item: QueryHistoryItem = {
    ...input,
    id: `q-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    bookmarked: false,
  };
  queryHistory.unshift(item);
  return item;
}

function inferQueryType(sql: string): string {
  const u = sql.toUpperCase();
  if (/\bJOIN\b/.test(u)) return 'JOIN';
  if (/\b(COUNT|SUM|AVG|MIN|MAX|GROUP BY)\b/.test(u)) return 'AGGREGATE';
  if (/\bWHERE\b/.test(u)) return 'FILTER';
  return 'SELECT';
}

function inferTablesUsed(sql: string, dbId: string): string[] {
  const schema = getSchemaForDatabase(dbId);
  const lower = sql.toLowerCase();
  return schema
    .map((t) => t.name)
    .filter((name) => new RegExp(`\\b${name.toLowerCase()}\\b`).test(lower));
}

function formatTimestamp(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(
    date.getHours()
  )}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

export function getQueryHistory(): QueryHistoryItem[] {
  return queryHistory;
}

export function toggleBookmark(historyId: string): { bookmarked: boolean; savedQuery?: SavedQueryItem } {
  const item = queryHistory.find((q) => q.id === historyId);
  if (!item) throw new Error('Query history item not found.');
  item.bookmarked = !item.bookmarked;

  if (item.bookmarked) {
    const existing = savedQueries.find((sq) => sq.sql === item.sql);
    if (!existing) {
      const sq: SavedQueryItem = {
        id: `sq-${Date.now()}`,
        title: item.question.length > 48 ? `${item.question.slice(0, 45)}...` : item.question,
        question: item.question,
        sql: item.sql,
        databaseName: item.databaseName,
        tags: [item.queryType, ...(item.tablesUsed.slice(0, 1) || [])].filter(Boolean),
        createdAt: item.executedAt,
        lastRunAt: item.executedAt,
      };
      savedQueries.unshift(sq);
      return { bookmarked: true, savedQuery: sq };
    }
    return { bookmarked: true, savedQuery: existing };
  } else {
    const idx = savedQueries.findIndex((sq) => sq.sql === item.sql);
    if (idx !== -1) savedQueries.splice(idx, 1);
    return { bookmarked: false };
  }
}

export function deleteHistoryItem(historyId: string): void {
  const idx = queryHistory.findIndex((q) => q.id === historyId);
  if (idx !== -1) {
    queryHistory.splice(idx, 1);
  }
}

export function getSavedQueries(): SavedQueryItem[] {
  return savedQueries;
}

export function saveCustomQuery(input: {
  title: string;
  question: string;
  sql: string;
  tags: string[];
}): SavedQueryItem {
  const conn = getActiveConnection();
  const item: SavedQueryItem = {
    id: `sq-${Date.now()}`,
    title: input.title.trim() || 'Saved SQL Query',
    question: input.question.trim() || input.title.trim(),
    sql: input.sql.trim(),
    databaseName: conn.name,
    tags: input.tags.length ? input.tags : ['Custom'],
    createdAt: formatTimestamp(new Date()),
  };
  savedQueries.unshift(item);
  return item;
}

export function deleteSavedQuery(id: string): void {
  const idx = savedQueries.findIndex((s) => s.id === id);
  if (idx !== -1) {
    const removed = savedQueries[idx];
    savedQueries.splice(idx, 1);
    for (const h of queryHistory) {
      if (h.sql === removed.sql) h.bookmarked = false;
    }
  }
}

export function getSettings(): AgentSettings {
  return { ...settings };
}

export function updateSettings(patch: Partial<AgentSettings>): AgentSettings {
  if (typeof patch.readOnlyMode === 'boolean') settings.readOnlyMode = patch.readOnlyMode;
  if (typeof patch.autoExecuteSql === 'boolean') settings.autoExecuteSql = patch.autoExecuteSql;
  if (typeof patch.maxResultRows === 'number' && patch.maxResultRows >= 10 && patch.maxResultRows <= 5000) {
    settings.maxResultRows = Math.round(patch.maxResultRows);
  }
  return getSettings();
}

export function getDashboardOverview() {
  const liveSuccessDelta =
    queryHistory.filter((q) => q.status === 'success').length - SEEDED_SUCCESS_COUNT;
  const liveFailedDelta =
    queryHistory.filter((q) => q.status === 'failed').length - SEEDED_FAILED_COUNT;
  const liveTotalDelta = queryHistory.length - SEEDED_HISTORY_COUNT;

  const totalQueries = Math.max(queryHistory.length, BASELINE_TOTAL_QUERIES + liveTotalDelta);
  const successfulQueries = Math.max(
    queryHistory.filter((q) => q.status === 'success').length,
    BASELINE_SUCCESS_QUERIES + liveSuccessDelta
  );
  const failedQueries = Math.max(
    queryHistory.filter((q) => q.status === 'failed').length,
    BASELINE_FAILED_QUERIES + liveFailedDelta
  );

  const successRate = totalQueries > 0 ? ((successfulQueries / totalQueries) * 100).toFixed(1) : '0.0';
  const failureRate = totalQueries > 0 ? ((failedQueries / totalQueries) * 100).toFixed(1) : '0.0';

  const activeConnection = getActiveConnection();
  const schema = getSchemaForDatabase(activeConnection.id);
  activeConnection.tableCount = schema.length;

  return {
    metrics: {
      totalQueries,
      successfulQueries,
      failedQueries,
      successRate,
      failureRate,
      weeklyTrend: '+12.4%',
    },
    activeConnection,
    recentQueries: queryHistory.slice(0, 5),
    schemaSummary: {
      tableCount: schema.length,
      totalRows: schema.reduce((acc, t) => acc + t.rowCount, 0),
    },
  };
}

export function getAnalyticsSummary() {
  const activeConnection = getActiveConnection();
  const schema = getSchemaForDatabase(activeConnection.id);

  const typeCounts: Record<string, number> = {
    SELECT: 0,
    JOIN: 0,
    AGGREGATE: 0,
    FILTER: 0,
    MUTATION: 0,
  };
  const tableUsage: Record<string, number> = {};

  for (const item of queryHistory) {
    typeCounts[item.queryType] = (typeCounts[item.queryType] || 0) + 1;
    for (const t of item.tablesUsed) {
      tableUsage[t] = (tableUsage[t] || 0) + 1;
    }
  }

  const avgLatencyMs =
    queryHistory.length > 0
      ? Math.round(queryHistory.reduce((s, q) => s + q.durationMs, 0) / queryHistory.length)
      : 0;

  // 7-day breakdown combining realistic baseline + live today activity
  const todaySuccess = queryHistory.filter(
    (q) => q.executedAt.startsWith('2026-12-08') && q.status === 'success'
  ).length;
  const todayFailed = queryHistory.filter(
    (q) => q.executedAt.startsWith('2026-12-08') && q.status === 'failed'
  ).length;

  const dailyVolume = [
    { day: 'Dec 02', success: 174, failed: 9 },
    { day: 'Dec 03', success: 189, failed: 11 },
    { day: 'Dec 04', success: 205, failed: 8 },
    { day: 'Dec 05', success: 192, failed: 10 },
    { day: 'Dec 06', success: 168, failed: 7 },
    { day: 'Dec 07', success: 214, failed: 10 },
    { day: 'Dec 08', success: 214 + todaySuccess, failed: 8 + todayFailed },
  ];

  const topTables = Object.entries(tableUsage)
    .map(([table, hits]) => ({ table, hits }))
    .sort((a, b) => b.hits - a.hits)
    .slice(0, 6);

  return {
    avgLatencyMs,
    dailyVolume,
    queryTypes: Object.entries(typeCounts)
      .filter(([, count]) => count > 0)
      .map(([type, count]) => ({ type, count })),
    topTables,
    tableSizes: schema
      .map((t) => ({ name: t.name, rowCount: t.rowCount, columns: t.columns.length }))
      .sort((a, b) => b.rowCount - a.rowCount),
  };
}
