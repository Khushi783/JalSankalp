
-- ==========================================
-- PART J: NOTIFICATIONS
-- ==========================================

CREATE TABLE IF NOT EXISTS notifications (
    notification_id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    complaint_id INT NULL,
    title VARCHAR(200) NOT NULL,
    message TEXT NOT NULL,
    notification_type VARCHAR(50),
    is_read BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(user_id)
);

-- Insert notification for worker
INSERT INTO notifications
(user_id, complaint_id, title, message, notification_type)
VALUES
(2, 1, 'New Task Assigned',
 'A new water leakage complaint has been assigned to you.',
 'assignment');

-- Insert notification for admin
INSERT INTO notifications
(user_id, complaint_id, title, message, notification_type)
VALUES
(1, 1, 'Task Overdue',
 'The assigned worker has not completed the task before the deadline.',
 'overdue');

-- Insert notification for citizen
INSERT INTO notifications
(user_id, complaint_id, title, message, notification_type)
VALUES
(3, 1, 'Complaint Resolved',
 'Your complaint has been verified and resolved.',
 'resolution');

-- Show notifications
SELECT *
FROM notifications
WHERE user_id = 1
ORDER BY created_at DESC;

-- Mark notification as read
UPDATE notifications
SET is_read = TRUE
WHERE notification_id = 1;
