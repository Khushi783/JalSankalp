const mysql = require('mysql2/promise');
const e = process.env;
module.exports = mysql.createPool({ host: e.DB_HOST, user: e.DB_USER, password: e.DB_PASSWORD,
  database: e.DB_NAME, port: Number(e.DB_PORT || 3306), connectionLimit: 10 });
