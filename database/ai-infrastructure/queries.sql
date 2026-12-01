-- The AI Land Rush: sample queries
-- Database: ai-infrastructure.db (Epoch AI data, CC BY 4.0)

-- 1. Which companies own the most AI power?
SELECT co.company_name AS owner,
       COUNT(*) AS sites,
       ROUND(SUM(dc.power_mw)) AS total_mw
FROM company_roles cr
JOIN companies co ON co.company_id = cr.company_id
JOIN data_centers dc ON dc.center_id = cr.center_id
WHERE cr.role = 'Owner'
GROUP BY co.company_name
ORDER BY total_mw DESC
LIMIT 10;

-- 2. Which AI companies run inside someone else's building?
SELECT u.company_name AS ai_company,
       o.company_name AS building_owner,
       COUNT(*) AS sites
FROM company_roles ur
JOIN company_roles orl ON orl.center_id = ur.center_id AND orl.role = 'Owner'
JOIN companies u ON u.company_id = ur.company_id
JOIN companies o ON o.company_id = orl.company_id
WHERE ur.role = 'User'
  AND ur.company_id <> orl.company_id
GROUP BY u.company_name, o.company_name
ORDER BY sites DESC;

-- 3. How much of the power is in each country?
SELECT country,
       COUNT(*) AS sites,
       ROUND(SUM(power_mw)) AS total_mw,
       ROUND(100.0 * SUM(power_mw) / (SELECT SUM(power_mw) FROM data_centers), 1) AS pct_of_power
FROM data_centers
GROUP BY country
ORDER BY total_mw DESC;

-- 4. What are the 10 biggest sites?
SELECT center_name, country, ROUND(power_mw) AS power_mw
FROM data_centers
ORDER BY power_mw DESC
LIMIT 10;

-- 5. Which chips show up at the most sites?
SELECT ch.chip_name, COUNT(DISTINCT cc.center_id) AS sites
FROM center_chips cc
JOIN chips ch ON ch.chip_id = cc.chip_id
WHERE cc.is_current = 1
GROUP BY ch.chip_name
ORDER BY sites DESC;
