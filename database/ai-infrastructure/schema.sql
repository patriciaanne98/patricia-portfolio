CREATE TABLE "data_centers_raw" (
	"Name"	TEXT,
	"Current H100 equivalents"	REAL,
	"Current power (MW)"	INTEGER,
	"Current total capital cost (2025 USD billions)"	REAL,
	"Owner"	TEXT,
	"Users"	TEXT,
	"Selected Sources"	TEXT,
	"Calculations sheet"	TEXT,
	"Project"	TEXT,
	"Current chip types"	TEXT,
	"All chip types"	TEXT,
	"Investors"	TEXT,
	"Construction companies"	TEXT,
	"Energy companies"	TEXT,
	"Country"	TEXT,
	"Address"	TEXT
);

CREATE TABLE companies (
company_id INTEGER PRIMARY KEY,
company_name TEXT NOT NULL UNIQUE
);

CREATE TABLE data_centers (
    center_id INTEGER PRIMARY KEY,
    center_name TEXT NOT NULL,
    country TEXT,
    address TEXT,
    power_mw REAL,
    capital_cost_billions REAL,
    h100_equivalents REAL
);

CREATE TABLE company_roles (
    role_id INTEGER PRIMARY KEY,
    company_id INTEGER NOT NULL,
    center_id INTEGER NOT NULL,
    role TEXT NOT NULL,
    confidence TEXT,
    FOREIGN KEY (company_id) REFERENCES companies(company_id),
    FOREIGN KEY (center_id) REFERENCES data_centers(center_id),
    UNIQUE (company_id, center_id, role)
);

CREATE VIEW company_names_split AS
WITH RECURSIVE all_companies AS (

    SELECT Name, Users AS company, 'User' AS role
    FROM data_centers_raw

    UNION ALL

    SELECT Name, Investors, 'Investor'
    FROM data_centers_raw

    UNION ALL

    SELECT Name, "Construction companies", 'Construction'
    FROM data_centers_raw

    UNION ALL

    SELECT Name, "Energy companies", 'Energy'
    FROM data_centers_raw

),

split(Name, role, company, remaining) AS (

    SELECT Name, role, '', company || ','
    FROM all_companies
    WHERE company IS NOT NULL
    AND TRIM(company) <> ''

    UNION ALL

    SELECT
        Name,
        role,
        TRIM(SUBSTR(remaining, 1, INSTR(remaining, ',') - 1)),
        SUBSTR(remaining, INSTR(remaining, ',') + 1)
    FROM split
    WHERE remaining <> ''

)

SELECT Name, company, role
FROM split
WHERE company <> ''
ORDER BY Name, role;

CREATE VIEW company_roles_staging AS
WITH RECURSIVE all_companies AS (

    SELECT Name, Users AS company, 'User' AS role
    FROM data_centers_raw

    UNION ALL

    SELECT Name, Investors, 'Investor'
    FROM data_centers_raw

    UNION ALL

    SELECT Name, "Construction companies", 'Construction'
    FROM data_centers_raw

    UNION ALL

    SELECT Name, "Energy companies", 'Energy'
    FROM data_centers_raw

),

split(Name, role, company, remaining) AS (

    SELECT Name, role, '', company || ','
    FROM all_companies
    WHERE company IS NOT NULL
    AND TRIM(company) <> ''

    UNION ALL

    SELECT
        Name,
        role,
        TRIM(SUBSTR(remaining, 1, INSTR(remaining, ',') - 1)),
        SUBSTR(remaining, INSTR(remaining, ',') + 1)
    FROM split
    WHERE remaining <> ''

)

SELECT Name, company, role
FROM split
WHERE company <> ''
ORDER BY Name, role;

CREATE TABLE chips (
    chip_id INTEGER PRIMARY KEY,
    chip_name TEXT NOT NULL UNIQUE
);

CREATE TABLE center_chips (
    center_chip_id INTEGER PRIMARY KEY,
    center_id INTEGER NOT NULL,
    chip_id INTEGER NOT NULL,
    is_current INTEGER NOT NULL CHECK (is_current IN (0, 1)),
    FOREIGN KEY (center_id) REFERENCES data_centers(center_id),
    FOREIGN KEY (chip_id) REFERENCES chips(chip_id),
    UNIQUE (center_id, chip_id)
);

CREATE VIEW chip_types_staging AS
WITH RECURSIVE chip_lists AS (

    SELECT Name, "Current chip types" AS chips, 1 AS is_current
    FROM data_centers_raw

    UNION ALL

    SELECT Name, "All chip types", 0
    FROM data_centers_raw

),

split(Name, chip_name, remaining, is_current) AS (

    SELECT Name, '', chips || ',', is_current
    FROM chip_lists
    WHERE chips IS NOT NULL
    AND TRIM(chips) <> ''

    UNION ALL

    SELECT
        Name,
        TRIM(SUBSTR(remaining, 1, INSTR(remaining, ',') - 1)),
        SUBSTR(remaining, INSTR(remaining, ',') + 1),
        is_current
    FROM split
    WHERE remaining <> ''

)

SELECT Name, chip_name, MAX(is_current) AS is_current
FROM split
WHERE chip_name <> ''
GROUP BY Name, chip_name;

CREATE TABLE "timelines_raw" (
	"Data center"	TEXT,
	"Date"	TEXT,
	"Construction status"	TEXT,
	"Buildings operational"	REAL,
	"IT power (MW)"	REAL,
	"Power (MW)"	REAL,
	"H100 equivalents"	REAL,
	"Performance (8-bit OP/s)"	REAL,
	"Total capital cost (2025 USD billions)"	REAL,
	"Compute cost (2025 USD billions)"	REAL,
	"Construction cost (2025 USD billions)"	REAL,
	"Annual operating cost (2025 USD billions)"	REAL,
	"Water use (MGD)"	TEXT,
	"Current H100 equivalents (from Data center)"	REAL
);

CREATE TABLE timelines (
    timeline_id INTEGER PRIMARY KEY,
    center_id INTEGER NOT NULL,
    observation_date TEXT NOT NULL,
    construction_status TEXT,
    buildings_operational REAL,
    it_power_mw REAL,
    power_mw REAL,
    h100_equivalents REAL,
    performance_ops REAL,
    capital_cost_billions REAL,
    compute_cost_billions REAL,
    construction_cost_billions REAL,
    annual_operating_cost_billions REAL,
    water_use_mgd TEXT,
    FOREIGN KEY (center_id) REFERENCES data_centers(center_id)
);