-- AUTO_ID_CACHE keeps the ids in order on TiDB Cloud. MySQL skips it.

CREATE TABLE IF NOT EXISTS tests (
  id INT AUTO_INCREMENT PRIMARY KEY,
  code VARCHAR(12) NOT NULL UNIQUE,          -- used in the join link
  title VARCHAR(120) NOT NULL,
  fields VARCHAR(500) NOT NULL,              -- details to collect: Full name, Email, Phone
  first_id INT NOT NULL,                     -- 7001
  seats INT NOT NULL,                        -- 70 means 7001 to 7070
  shuffle_options BOOLEAN NOT NULL,
  app_only BOOLEAN NOT NULL DEFAULT TRUE,    -- phones need the Android app
  status ENUM('draft', 'live', 'ended') NOT NULL DEFAULT 'draft',
  started_at BIGINT,                         -- all times are saved in milliseconds
  ends_at BIGINT,
  result_out BOOLEAN NOT NULL DEFAULT FALSE
) /*T![auto_id_cache] AUTO_ID_CACHE=1 */;

CREATE TABLE IF NOT EXISTS sections (
  id INT AUTO_INCREMENT PRIMARY KEY,
  test_id INT NOT NULL,
  title VARCHAR(80) NOT NULL,                -- Aptitude, Reasoning, English
  minutes INT NOT NULL,                      -- time limit of this section
  extra INT NOT NULL DEFAULT 0,              -- minutes added by the admin during the test
  FOREIGN KEY (test_id) REFERENCES tests(id) ON DELETE CASCADE
) /*T![auto_id_cache] AUTO_ID_CACHE=1 */;

CREATE TABLE IF NOT EXISTS questions (
  id INT AUTO_INCREMENT PRIMARY KEY,
  test_id INT NOT NULL,
  section_id INT NOT NULL,
  type ENUM('single', 'multiple', 'text', 'written') NOT NULL, -- written: the admin gives the marks
  question TEXT NOT NULL,
  options TEXT NOT NULL,                     -- JSON list, empty for typed answer
  answer TEXT NOT NULL,                      -- JSON list of correct answers
  tamil TEXT,                                -- JSON { question, options: { "8 days": "8 நாட்கள்" } }
  marks DECIMAL(5,2) NOT NULL,
  minus_marks DECIMAL(5,2) NOT NULL,         -- cut for a wrong answer
  FOREIGN KEY (test_id) REFERENCES tests(id) ON DELETE CASCADE,
  FOREIGN KEY (section_id) REFERENCES sections(id) ON DELETE CASCADE
) /*T![auto_id_cache] AUTO_ID_CACHE=1 */;

CREATE TABLE IF NOT EXISTS pictures (
  id INT AUTO_INCREMENT PRIMARY KEY,         -- a changed picture gets a new id, so the browser never shows the old one
  question_id INT NOT NULL UNIQUE,
  data MEDIUMBLOB NOT NULL,                  -- JPG file
  FOREIGN KEY (question_id) REFERENCES questions(id) ON DELETE CASCADE
) /*T![auto_id_cache] AUTO_ID_CACHE=1 */;

CREATE TABLE IF NOT EXISTS candidates (
  id INT AUTO_INCREMENT PRIMARY KEY,
  test_id INT NOT NULL,
  exam_id INT,                               -- 7001, 7002... given when admin accepts
  pin CHAR(6) NOT NULL,                      -- to log in again
  token CHAR(36) NOT NULL UNIQUE,            -- saved in the browser, only one device works
  details TEXT NOT NULL,                     -- JSON { "Full name": "Priya" }
  status ENUM('pending', 'accepted', 'rejected', 'writing', 'submitted') NOT NULL DEFAULT 'pending',
  answers MEDIUMTEXT,                        -- JSON { questionId: ["answer"] }
  answered INT NOT NULL DEFAULT 0,           -- number of answers, for the admin page
  written TEXT,                              -- marks given by the admin, JSON { questionId: marks }
  unchecked INT NOT NULL DEFAULT 0,          -- written answers that have no marks yet
  reason VARCHAR(100),                       -- why the test was submitted or is stopped now
  score TEXT,                                -- marks counted by the system, JSON { sectionId: marks }
  final_score TEXT,                          -- marks after admin change, JSON { sectionId: marks }
  last_seen BIGINT,
  UNIQUE (test_id, exam_id)                  -- no foreign key to tests: TiDB would lock the test when 70 people join together
) /*T![auto_id_cache] AUTO_ID_CACHE=1 */;

CREATE TABLE IF NOT EXISTS logs (
  id INT AUTO_INCREMENT PRIMARY KEY,
  candidate_id INT NOT NULL,
  event VARCHAR(150) NOT NULL,
  time BIGINT NOT NULL,
  FOREIGN KEY (candidate_id) REFERENCES candidates(id) ON DELETE CASCADE
) /*T![auto_id_cache] AUTO_ID_CACHE=1 */;
