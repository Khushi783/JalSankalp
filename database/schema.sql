DROP DATABASE IF EXISTS jalsankalp_db;
CREATE DATABASE jalsankalp_db;
USE jalsankalp_db;

-- 1. Users
CREATE TABLE users (
    id          INT AUTO_INCREMENT PRIMARY KEY,
    full_name   VARCHAR(100) NOT NULL,
    email       VARCHAR(150) NOT NULL UNIQUE,
    phone       VARCHAR(15)  NOT NULL,
    password    VARCHAR(100) NOT NULL,
    role        ENUM('user','admin') NOT NULL DEFAULT 'user',
    address     VARCHAR(255),
    city        VARCHAR(100),
    district    VARCHAR(100),
    state       VARCHAR(100),
    pincode     VARCHAR(10),
    latitude    DOUBLE,
    longitude   DOUBLE,
    created_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 2. Complaints
CREATE TABLE complaints (
    id          INT AUTO_INCREMENT PRIMARY KEY,
    user_id     INT NOT NULL,
    title       VARCHAR(150) NOT NULL,
    description TEXT NOT NULL,
    category    VARCHAR(50) NOT NULL,
    image       VARCHAR(255),
    address     VARCHAR(255) NOT NULL,
    latitude    DOUBLE NOT NULL,
    longitude   DOUBLE NOT NULL,
    status      ENUM('Pending','In Progress','Resolved','Rejected') NOT NULL DEFAULT 'Pending',
    created_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX (user_id),
    INDEX (category, latitude),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- 3. Locations
CREATE TABLE locations (
    id           INT AUTO_INCREMENT PRIMARY KEY,
    user_id      INT NOT NULL,
    complaint_id INT,
    address      VARCHAR(255),
    latitude     DOUBLE NOT NULL,
    longitude    DOUBLE NOT NULL,
    created_at   TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (complaint_id) REFERENCES complaints(id) ON DELETE CASCADE
);

-- 4. AI analysis
CREATE TABLE ai_analysis (
    id               INT AUTO_INCREMENT PRIMARY KEY,
    complaint_id     INT NOT NULL,
    analysis         TEXT,
    severity         ENUM('Low','Medium','High'),
    suggested_action TEXT,
    created_at       TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (complaint_id) REFERENCES complaints(id) ON DELETE CASCADE
);

-- 5. Duplicate complaints
CREATE TABLE duplicate_complaints (
    id                   INT AUTO_INCREMENT PRIMARY KEY,
    complaint_id         INT NOT NULL,
    matched_complaint_id INT NOT NULL,
    distance             DOUBLE NOT NULL,
    similarity_score     DOUBLE NOT NULL,
    created_at           TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (complaint_id, matched_complaint_id),
    FOREIGN KEY (complaint_id) REFERENCES complaints(id) ON DELETE CASCADE,
    FOREIGN KEY (matched_complaint_id) REFERENCES complaints(id) ON DELETE CASCADE
);

SHOW TABLES;
