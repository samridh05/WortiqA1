ALTER TABLE users ADD COLUMN username VARCHAR(30);
ALTER TABLE users ADD CONSTRAINT uk_users_username UNIQUE (username);
