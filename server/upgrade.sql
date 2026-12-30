-- Changes a version 1 database to version 2. Runs only once and keeps all old data.

-- old tests get one section with their old time limit
INSERT INTO sections (test_id, title, minutes) SELECT id, 'Section 1', minutes FROM tests;
ALTER TABLE questions
  ADD section_id INT AFTER test_id,
  ADD FOREIGN KEY (section_id) REFERENCES sections(id) ON DELETE CASCADE;
UPDATE questions q JOIN sections s ON s.test_id = q.test_id SET q.section_id = s.id;

-- 8.50 becomes {"12":8.50}, marks are now saved for each section
ALTER TABLE candidates MODIFY answers MEDIUMTEXT, MODIFY score TEXT, MODIFY final_score TEXT;
UPDATE candidates c JOIN sections s ON s.test_id = c.test_id
SET c.score = CONCAT('{"', s.id, '":', c.score, '}'),
    c.final_score = CONCAT('{"', s.id, '":', c.final_score, '}')
WHERE c.score IS NOT NULL;

ALTER TABLE tests ADD started_at BIGINT AFTER status;
UPDATE tests SET started_at = ends_at - minutes * 60000;
ALTER TABLE tests DROP minutes;
