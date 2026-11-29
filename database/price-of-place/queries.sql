-- THE PRICE OF PLACE
-- Real Estate Purchasing Power Analysis

-- Query 1: Number of properties per city
SELECT
    c.city_name,
    COUNT(p.property_id) AS total_properties
FROM properties p
JOIN cities c ON p.city_id = c.city_id
GROUP BY c.city_id;

-- Query 2: Average price, size and price per square foot
SELECT
    c.city_name,
    ROUND(AVG(p.listing_price), 2) AS avg_price,
    ROUND(AVG(p.square_feet), 2) AS avg_sqft,
    ROUND(AVG(p.listing_price * 1.0 / p.square_feet), 2)
        AS avg_price_per_sqft
FROM properties p
JOIN cities c ON p.city_id = c.city_id
GROUP BY c.city_id
ORDER BY avg_sqft DESC;

-- Query 3: Property type distribution
SELECT
    c.city_name,
    t.type_name,
    COUNT(p.property_id) AS total_properties
FROM properties p
JOIN cities c ON p.city_id = c.city_id
JOIN property_types t ON p.type_id = t.type_id
GROUP BY c.city_id, t.type_id
ORDER BY c.city_id, total_properties DESC;

-- Query 4: Estimated purchasing power of $1 million
SELECT
    c.city_name,
    ROUND(1000000.0 / AVG(p.listing_price * 1.0 / p.square_feet), 0)
        AS sqft_for_one_million
FROM properties p
JOIN cities c ON p.city_id = c.city_id
GROUP BY c.city_id
ORDER BY sqft_for_one_million DESC;
