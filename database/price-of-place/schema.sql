CREATE TABLE cities (
    city_id INTEGER PRIMARY KEY,
    city_name TEXT NOT NULL,
    state TEXT NOT NULL,
    UNIQUE (city_name, state)
);
CREATE TABLE property_types (
    type_id INTEGER PRIMARY KEY,
    type_name TEXT NOT NULL UNIQUE
);
CREATE TABLE properties (
    property_id INTEGER PRIMARY KEY,
    city_id INTEGER NOT NULL,
    type_id INTEGER NOT NULL,
    listing_price INTEGER NOT NULL CHECK (listing_price > 0),
    square_feet INTEGER NOT NULL CHECK (square_feet > 0),
    bedrooms INTEGER CHECK (bedrooms >= 0),
    bathrooms REAL CHECK (bathrooms >= 0),
    source_url TEXT NOT NULL UNIQUE,
    date_collected TEXT NOT NULL,
    FOREIGN KEY (city_id) REFERENCES cities(city_id),
    FOREIGN KEY (type_id) REFERENCES property_types(type_id)
);
