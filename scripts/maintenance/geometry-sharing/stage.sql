-- Apply with shared_geometry_migrate.py, not the generic migration runner.
-- Additive stage; the original table remains the authoritative reader.
CREATE TABLE hydro_geometry_payloads (
 geometry_id INTEGER PRIMARY KEY,
 geometry_geojson TEXT NOT NULL COLLATE BINARY,
 raw_coordinates TEXT NOT NULL COLLATE BINARY,
 UNIQUE(geometry_geojson,raw_coordinates)
);
CREATE TABLE hydro_polygon_observations (
 id TEXT PRIMARY KEY,source_type TEXT NOT NULL,source_version TEXT NOT NULL,polygon_id TEXT NOT NULL,
 name TEXT,centroid_lon REAL,centroid_lat REAL,
 bbox_min_lon REAL,bbox_min_lat REAL,bbox_max_lon REAL,bbox_max_lat REAL,
 geometry_id INTEGER NOT NULL REFERENCES hydro_geometry_payloads(geometry_id),updated_at TEXT NOT NULL,
 UNIQUE(source_type,source_version,polygon_id)
);
CREATE INDEX idx_hydro_polygon_observations_source ON hydro_polygon_observations(source_type,source_version);
CREATE INDEX idx_hydro_polygon_observations_bbox ON hydro_polygon_observations(source_type,bbox_min_lon,bbox_max_lon,bbox_min_lat,bbox_max_lat);
CREATE INDEX idx_hydro_polygon_observations_archive_cursor ON hydro_polygon_observations(source_type,source_version,CAST(polygon_id AS INTEGER));
CREATE TABLE geometry_sharing_migration (
 id INTEGER PRIMARY KEY CHECK(id=1),phase TEXT NOT NULL,
 high_water INTEGER NOT NULL,copied_through INTEGER NOT NULL DEFAULT 0,
 verified_rows INTEGER NOT NULL DEFAULT 0,guard INTEGER NOT NULL DEFAULT 1 CHECK(guard=1)
);
INSERT INTO geometry_sharing_migration(id,phase,high_water)
 SELECT 1,'copying',COALESCE(MAX(rowid),0) FROM hydro_polygon_geometries;
CREATE VIEW hydro_polygon_geometries_shared AS SELECT o.id,o.source_type,o.source_version,o.polygon_id,o.name,o.centroid_lon,o.centroid_lat,o.bbox_min_lon,o.bbox_min_lat,o.bbox_max_lon,o.bbox_max_lat,p.geometry_geojson,p.raw_coordinates,o.updated_at FROM hydro_polygon_observations o JOIN hydro_geometry_payloads p ON p.geometry_id=o.geometry_id;
CREATE TRIGGER geometry_sharing_mirror_insert AFTER INSERT ON hydro_polygon_geometries BEGIN
INSERT INTO hydro_geometry_payloads(geometry_geojson,raw_coordinates)
 SELECT NEW.geometry_geojson,NEW.raw_coordinates WHERE NOT EXISTS (
 SELECT 1 FROM hydro_geometry_payloads WHERE geometry_geojson=NEW.geometry_geojson COLLATE BINARY AND raw_coordinates=NEW.raw_coordinates COLLATE BINARY);
 INSERT OR REPLACE INTO hydro_polygon_observations VALUES(
 NEW.id,NEW.source_type,NEW.source_version,NEW.polygon_id,NEW.name,NEW.centroid_lon,NEW.centroid_lat,NEW.bbox_min_lon,NEW.bbox_min_lat,NEW.bbox_max_lon,NEW.bbox_max_lat,
 (SELECT geometry_id FROM hydro_geometry_payloads WHERE geometry_geojson=NEW.geometry_geojson COLLATE BINARY AND raw_coordinates=NEW.raw_coordinates COLLATE BINARY),NEW.updated_at);
END;
CREATE TRIGGER geometry_sharing_mirror_update AFTER UPDATE ON hydro_polygon_geometries BEGIN
DELETE FROM hydro_polygon_observations WHERE id=OLD.id;
INSERT INTO hydro_geometry_payloads(geometry_geojson,raw_coordinates)
 SELECT NEW.geometry_geojson,NEW.raw_coordinates WHERE NOT EXISTS (
 SELECT 1 FROM hydro_geometry_payloads WHERE geometry_geojson=NEW.geometry_geojson COLLATE BINARY AND raw_coordinates=NEW.raw_coordinates COLLATE BINARY);
 INSERT OR REPLACE INTO hydro_polygon_observations VALUES(
 NEW.id,NEW.source_type,NEW.source_version,NEW.polygon_id,NEW.name,NEW.centroid_lon,NEW.centroid_lat,NEW.bbox_min_lon,NEW.bbox_min_lat,NEW.bbox_max_lon,NEW.bbox_max_lat,
 (SELECT geometry_id FROM hydro_geometry_payloads WHERE geometry_geojson=NEW.geometry_geojson COLLATE BINARY AND raw_coordinates=NEW.raw_coordinates COLLATE BINARY),NEW.updated_at);
END;
CREATE TRIGGER geometry_sharing_mirror_delete AFTER DELETE ON hydro_polygon_geometries BEGIN
DELETE FROM hydro_polygon_observations WHERE id=OLD.id;

END;
