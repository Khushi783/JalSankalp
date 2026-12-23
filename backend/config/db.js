
const mysql = require('mysql2/promise');
const e = process.env;

const poolConfig = {
  host: e.DB_HOST,
  user: e.DB_USER,
  password: e.DB_PASSWORD,
  database: e.DB_NAME,
  port: Number(e.DB_PORT || 3306),
  connectionLimit: 10
};

// Enable SSL only when DB_SSL is set to true
if (e.DB_SSL === 'true') {
  poolConfig.ssl = {
    minVersion: 'TLSv1.2'
  };
}

module.exports = mysql.createPool(poolConfig);
