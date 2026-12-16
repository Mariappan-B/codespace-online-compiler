CREATE TABLE IF NOT EXISTS execution_history (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id BIGINT UNSIGNED NOT NULL,
  program_id BIGINT UNSIGNED NULL,
  language VARCHAR(32) NOT NULL,
  status VARCHAR(64) NOT NULL,
  execution_time_ms DECIMAL(10, 3) NULL,
  memory_kb INT UNSIGNED NULL,
  executed_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_execution_history_user_executed (user_id, executed_at),
  KEY idx_execution_history_program_id (program_id),
  CONSTRAINT fk_execution_history_user
    FOREIGN KEY (user_id) REFERENCES users (id)
    ON DELETE CASCADE
    ON UPDATE CASCADE,
  CONSTRAINT fk_execution_history_program
    FOREIGN KEY (program_id) REFERENCES programs (id)
    ON DELETE SET NULL
    ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
