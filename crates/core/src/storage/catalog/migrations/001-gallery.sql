CREATE TABLE results (
    folder TEXT NOT NULL,
    result_id TEXT NOT NULL,
    record_path TEXT NOT NULL,
    section TEXT,
    published_seconds INTEGER,
    published_nanos INTEGER,
    summary TEXT NOT NULL,
    PRIMARY KEY (folder, result_id)
) STRICT;

CREATE INDEX gallery_order
ON results (folder, published_seconds DESC, published_nanos DESC, record_path);
