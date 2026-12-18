CREATE TABLE projections (
    folder TEXT NOT NULL PRIMARY KEY,
    fingerprint BLOB NOT NULL,
    metadata TEXT NOT NULL
) STRICT;
