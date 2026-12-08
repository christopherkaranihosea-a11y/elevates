CREATE TABLE IF NOT EXISTS member_follows (
 follower_user_id TEXT NOT NULL,
 followed_user_id TEXT NOT NULL,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 PRIMARY KEY (follower_user_id, followed_user_id),
 CHECK (follower_user_id <> followed_user_id)
);
CREATE INDEX IF NOT EXISTS member_follows_followed_idx ON member_follows(followed_user_id, created_at DESC);
ALTER TABLE member_profiles ADD COLUMN IF NOT EXISTS lecturer_verified BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE member_profiles ADD COLUMN IF NOT EXISTS lecturer_request_status TEXT NOT NULL DEFAULT 'none';
ALTER TABLE member_profiles ADD COLUMN IF NOT EXISTS lecturer_request_note TEXT NOT NULL DEFAULT '';

CREATE TABLE IF NOT EXISTS exam_question_bank (
 id BIGSERIAL PRIMARY KEY,
 unit_code TEXT NOT NULL,
 unit_title TEXT NOT NULL DEFAULT '',
 topic TEXT NOT NULL DEFAULT '',
 question TEXT NOT NULL,
 options JSONB NOT NULL DEFAULT '[]'::jsonb,
 correct_answer TEXT NOT NULL,
 explanation TEXT NOT NULL DEFAULT '',
 difficulty TEXT NOT NULL DEFAULT 'standard',
 created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS exam_question_bank_unit_idx ON exam_question_bank(unit_code, id);

CREATE TABLE IF NOT EXISTS lecturer_exams (
 id BIGSERIAL PRIMARY KEY,
 creator_user_id TEXT NOT NULL,
 title TEXT NOT NULL,
 unit_code TEXT NOT NULL,
 unit_title TEXT NOT NULL DEFAULT '',
 instructions TEXT NOT NULL DEFAULT '',
 starts_at TIMESTAMPTZ,
 ends_at TIMESTAMPTZ,
 duration_minutes INTEGER NOT NULL DEFAULT 30 CHECK(duration_minutes BETWEEN 1 AND 300),
 published BOOLEAN NOT NULL DEFAULT false,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS lecturer_exam_questions (
 id BIGSERIAL PRIMARY KEY,
 exam_id BIGINT NOT NULL REFERENCES lecturer_exams(id) ON DELETE CASCADE,
 question TEXT NOT NULL,
 options JSONB NOT NULL DEFAULT '[]'::jsonb,
 correct_answer TEXT NOT NULL,
 explanation TEXT NOT NULL DEFAULT '',
 marks NUMERIC(6,2) NOT NULL DEFAULT 1 CHECK(marks > 0),
 position INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS exam_attempts (
 id BIGSERIAL PRIMARY KEY,
 exam_id BIGINT REFERENCES lecturer_exams(id) ON DELETE CASCADE,
 user_id TEXT NOT NULL,
 unit_code TEXT NOT NULL,
 mode TEXT NOT NULL CHECK(mode IN ('practice','cat')),
 score NUMERIC(8,2) NOT NULL DEFAULT 0,
 total_marks NUMERIC(8,2) NOT NULL DEFAULT 0,
 submitted_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS exam_sessions (
 exam_id BIGINT NOT NULL REFERENCES lecturer_exams(id) ON DELETE CASCADE,
 user_id TEXT NOT NULL,
 started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 submitted_at TIMESTAMPTZ,
 PRIMARY KEY (exam_id,user_id)
);
CREATE TABLE IF NOT EXISTS exam_attempt_answers (
 id BIGSERIAL PRIMARY KEY,
 attempt_id BIGINT NOT NULL REFERENCES exam_attempts(id) ON DELETE CASCADE,
 question_id BIGINT NOT NULL,
 answer TEXT NOT NULL DEFAULT '',
 is_correct BOOLEAN NOT NULL DEFAULT false,
 marks_awarded NUMERIC(6,2) NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS exam_attempts_user_idx ON exam_attempts(user_id, submitted_at DESC);

INSERT INTO exam_question_bank(unit_code,unit_title,topic,question,options,correct_answer,explanation) VALUES
('EPS 3201','Educational Psychology','Learning theories','Which theory explains learning through consequences that strengthen or weaken behaviour?','["Classical conditioning","Operant conditioning","Gestalt theory","Psychoanalysis"]','Operant conditioning','Operant conditioning explains how reinforcement and punishment influence the likelihood of behaviour.'),
('EPS 3201','Educational Psychology','Learning theories','In observational learning, a learner primarily acquires behaviour by:','["Memorising definitions","Watching and modelling others","Receiving punishment only","Repeating without attention"]','Watching and modelling others','Social learning theory emphasises attention, retention, reproduction and motivation in modelling.'),
('EPS 3201','Educational Psychology','Cognitive development','According to Piaget, conservation is generally associated with which stage?','["Sensorimotor","Pre-operational","Concrete operational","Formal operational"]','Concrete operational','Children in the concrete operational stage develop logical reasoning about concrete objects, including conservation.'),
('EPS 3201','Educational Psychology','Motivation','Which classroom practice is most likely to support intrinsic motivation?','["Threatening punishment","Offering meaningful choice and relevant tasks","Using rewards for every action","Comparing learners publicly"]','Offering meaningful choice and relevant tasks','Autonomy, relevance and a sense of competence can support intrinsic motivation.'),
('DLI 3101','Theory of Literature and Stylistics','Stylistics','Foregrounding in stylistics refers to:','["Removing all figurative language","Making a language feature prominent through deviation or patterning","Summarising the plot","Listing characters"]','Making a language feature prominent through deviation or patterning','Foregrounding draws attention to language through unusual choices or repeated patterns.'),
('DLI 3101','Theory of Literature and Stylistics','Literary theory','A feminist reading of a novel is most likely to examine:','["Only the publication date","Gender, power, representation and voice","The number of chapters only","The author’s handwriting"]','Gender, power, representation and voice','Feminist criticism examines how texts represent gender relations and structures of power.'),
('DLI 3101','Theory of Literature and Stylistics','Literary theory','Structuralism is especially concerned with:','["Underlying systems and relationships that produce meaning","The author’s private bank records","Only moral lessons","The reader’s age"]','Underlying systems and relationships that produce meaning','Structuralist approaches examine systems, codes and relations underlying cultural texts.'),
('DLI 3101','Theory of Literature and Stylistics','Stylistics','Which is the best evidence in a stylistic analysis?','["A brief quotation analysed for its language effects","A plot summary alone","An unsupported opinion","The book cover colour"]','A brief quotation analysed for its language effects','Stylistics links specific textual choices to meaning and reader effect.'),
('EEL 3101','Basic Phonetics and Phonology of English','Phonetics','The place of articulation of /p/ is:','["Alveolar","Bilabial","Velar","Dental"]','Bilabial','The two lips come together to produce the bilabial plosive /p/.'),
('EEL 3101','Basic Phonetics and Phonology of English','Vowels','A diphthong is a vowel sound that:','["Has a change in quality within one syllable","Is always voiceless","Has no tongue movement","Occurs only in unstressed syllables"]','Has a change in quality within one syllable','A diphthong involves a glide from one vowel quality towards another within one syllable.'),
('EEL 3101','Basic Phonetics and Phonology of English','Phonology','A minimal pair consists of two words that:','["Differ in one phoneme and have different meanings","Have the same spelling","Contain the same number of letters","Rhyme in every case"]','Differ in one phoneme and have different meanings','Minimal pairs demonstrate contrastive phonemes in a language.'),
('EEL 3101','Basic Phonetics and Phonology of English','Syllables','The nucleus of a syllable is most commonly:','["A vowel","A punctuation mark","A prefix","A consonant cluster only"]','A vowel','The nucleus is the central, usually most sonorous part of a syllable.'),
('DFN 3100','History of Education','Kenyan education','Which description best characterises many traditional African education systems?','["Learning was entirely separated from community life","Learning was integrated with practical life, values and community participation","Only written examinations were used","Education was restricted to universities"]','Learning was integrated with practical life, values and community participation','Traditional systems often used participation, observation, oral instruction and initiation into community responsibilities.'),
('DFN 3100','History of Education','Colonial education','A major criticism of colonial education in Kenya was that it often:','["Ignored all European languages","Prioritised colonial administrative and economic needs","Had no connection to religion","Was universally available to all"]','Prioritised colonial administrative and economic needs','Colonial provision and curriculum frequently reflected missionary and colonial administrative priorities.'),
('DFN 3100','History of Education','Historical methods','When comparing education reforms across different periods, a historian should first:','["Ignore the social context","Establish chronology and the context of each reform","Assume every reform had identical effects","Use rumours as primary evidence"]','Establish chronology and the context of each reform','Historical analysis depends on chronology, context and evaluation of evidence.'),
('DLI 3100','Introduction to Literature and Literary Criticism','Literary genres','Which feature most clearly distinguishes drama from prose fiction?','["It is always written in rhyme","It is designed primarily for performance through dialogue and action","It has no characters","It cannot represent conflict"]','It is designed primarily for performance through dialogue and action','Drama is written for performance and communicates through dialogue, action and stagecraft.'),
('DLI 3100','Introduction to Literature and Literary Criticism','Literary devices','A symbol in a literary text is:','["An object or image that carries additional meaning","A list of chapter titles","A spelling error","A factual footnote only"]','An object or image that carries additional meaning','A symbol points beyond its literal presence to wider ideas or associations.'),
('DLI 3100','Introduction to Literature and Literary Criticism','Literary criticism','A strong literary analysis should:','["Retell the whole plot","Make a claim and support it with textual evidence and interpretation","Avoid quotations completely","List characters without explanation"]','Make a claim and support it with textual evidence and interpretation','Critical analysis explains how textual details support an interpretation.'),
('DLI 3200','Literature and Gender','Feminist criticism','Patriarchy refers broadly to:','["A system of social relations in which men hold disproportionate power","A type of poetic metre","A narrative point of view","A theatre lighting technique"]','A system of social relations in which men hold disproportionate power','Feminist criticism examines structures and practices that privilege men and restrict others.'),
('DLI 3200','Literature and Gender','Representation','In literary analysis, agency refers to a character’s:','["Capacity to make choices and act","Physical height","Number of appearances","Accent only"]','Capacity to make choices and act','Agency concerns the ability to make decisions and influence events.'),
('DLI 3200','Literature and Gender','Intersectionality','Intersectionality helps readers examine:','["Only one identity category at a time","How social identities and systems of power overlap","The order of chapters","The author’s handwriting"]','How social identities and systems of power overlap','Intersectionality considers how categories such as gender, class and race interact.'),
('DPS 3150','Introduction to Psychology','Research methods','A controlled experiment is especially useful when a researcher wants to:','["Test a possible causal relationship while controlling variables","Collect rumours","Avoid measuring outcomes","Describe a single historical event only"]','Test a possible causal relationship while controlling variables','Experiments manipulate an independent variable and control other factors to test effects.'),
('DPS 3150','Introduction to Psychology','Memory','Which process involves bringing stored information back into awareness?','["Encoding","Retrieval","Extinction","Perception"]','Retrieval','Retrieval is the process of accessing information stored in memory.'),
('DPS 3150','Introduction to Psychology','Learning','A reinforcer is a consequence that:','["Increases the likelihood of a behaviour","Always causes fear","Reduces all learning","Has no effect on behaviour"]','Increases the likelihood of a behaviour','Reinforcement strengthens the behaviour it follows.'),
('CIT 3117','Introduction to Computers and Applications','Computer fundamentals','Which component is commonly described as the computer’s main processing unit?','["CPU","Monitor","Keyboard","Printer"]','CPU','The central processing unit executes instructions and processes data.'),
('CIT 3117','Introduction to Computers and Applications','Information literacy','Which action best helps verify an online claim?','["Share it immediately","Check the original source and compare with independent credible sources","Trust the number of likes","Rely only on the headline"]','Check the original source and compare with independent credible sources','Verification requires checking provenance, evidence, date and independent corroboration.'),
('CIT 3117','Introduction to Computers and Applications','Cybersecurity','A strong password should generally be:','["Unique and difficult to guess","The same on every website","Your birth date","Shared with friends"]','Unique and difficult to guess','Unique passwords reduce the impact of a compromised account; a password manager can help.'),
('DFN 3300','Philosophy of Education','Educational philosophies','Pragmatism places strong emphasis on:','["Learning through experience, inquiry and practical problem-solving","Memorising fixed truths without questioning","Rejecting all experience","Learning only through punishment"]','Learning through experience, inquiry and practical problem-solving','Pragmatist approaches value experience, inquiry and the practical consequences of ideas.'),
('DFN 3300','Philosophy of Education','Educational aims','A philosophy of education helps teachers primarily to:','["Clarify aims, values and assumptions guiding educational decisions","Replace all lesson planning","Avoid ethical questions","Eliminate learner differences"]','Clarify aims, values and assumptions guiding educational decisions','Philosophy examines the purposes, values and assumptions that guide education.'),
('DFN 3300','Philosophy of Education','Knowledge','Epistemology is the branch of philosophy concerned with:','["Knowledge and justification","Beauty only","Political elections","Physical fitness"]','Knowledge and justification','Epistemology studies the nature, sources and limits of knowledge.')
ON CONFLICT DO NOTHING;
