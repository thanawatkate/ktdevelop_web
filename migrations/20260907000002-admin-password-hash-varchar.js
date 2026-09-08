'use strict';

exports.up = function (db, callback) {
  db.runSql(
    `ALTER TABLE admin_users
       MODIFY password_hash VARCHAR(255) NOT NULL`,
    callback
  );
};

exports.down = function (db, callback) {
  db.runSql(
    `ALTER TABLE admin_users
       MODIFY password_hash CHAR(64) NOT NULL`,
    callback
  );
};

exports._meta = { version: 1 };
