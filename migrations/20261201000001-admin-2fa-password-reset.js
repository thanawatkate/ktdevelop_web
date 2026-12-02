'use strict';

// Admin password reset (email token) + TOTP 2FA with recovery codes.

exports.up = function (db, callback) {
  db.runSql(
    `ALTER TABLE admin_users
       ADD COLUMN session_version     INT UNSIGNED NOT NULL DEFAULT 0,
       ADD COLUMN totp_secret_enc     VARCHAR(255) NULL,
       ADD COLUMN totp_enabled        TINYINT(1)   NOT NULL DEFAULT 0,
       ADD COLUMN totp_last_step      BIGINT       NULL,
       ADD COLUMN password_changed_at TIMESTAMP    NULL;

    CREATE TABLE IF NOT EXISTS admin_password_resets (
      id            INT UNSIGNED NOT NULL AUTO_INCREMENT,
      admin_user_id INT UNSIGNED NOT NULL,
      token_hash    CHAR(64)     NOT NULL,
      expires_at    DATETIME     NOT NULL,
      used_at       DATETIME     NULL,
      ip            VARCHAR(45)  NULL,
      created_at    TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (id),
      UNIQUE KEY uq_admin_password_resets_token (token_hash),
      KEY idx_admin_password_resets_user (admin_user_id),
      CONSTRAINT fk_admin_password_resets_user
        FOREIGN KEY (admin_user_id) REFERENCES admin_users (id)
        ON DELETE CASCADE ON UPDATE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

    CREATE TABLE IF NOT EXISTS admin_recovery_codes (
      id            INT UNSIGNED NOT NULL AUTO_INCREMENT,
      admin_user_id INT UNSIGNED NOT NULL,
      code_hash     CHAR(64)     NOT NULL,
      used_at       DATETIME     NULL,
      created_at    TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (id),
      KEY idx_admin_recovery_codes_user (admin_user_id),
      CONSTRAINT fk_admin_recovery_codes_user
        FOREIGN KEY (admin_user_id) REFERENCES admin_users (id)
        ON DELETE CASCADE ON UPDATE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`,
    callback
  );
};

exports.down = function (db, callback) {
  db.runSql(
    `DROP TABLE IF EXISTS admin_recovery_codes;
    DROP TABLE IF EXISTS admin_password_resets;
    ALTER TABLE admin_users
      DROP COLUMN password_changed_at,
      DROP COLUMN totp_last_step,
      DROP COLUMN totp_enabled,
      DROP COLUMN totp_secret_enc,
      DROP COLUMN session_version;`,
    callback
  );
};

exports._meta = { version: 1 };
