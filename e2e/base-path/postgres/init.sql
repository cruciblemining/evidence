-- Small deterministic tables for the base-path end-to-end fixture.
CREATE TABLE sales (region text NOT NULL, amount integer NOT NULL, page text NOT NULL);
INSERT INTO sales VALUES
	('QLD', 120, '/detail'),
	('NSW', 80, '/detail'),
	('VIC', 50, '/finance/margins');

CREATE TABLE regions (id text NOT NULL, value integer NOT NULL);
INSERT INTO regions VALUES ('north', 10), ('south', 20);
