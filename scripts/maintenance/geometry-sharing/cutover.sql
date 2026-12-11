-- The runner sends this entire file as ONE atomic D1 batch.
UPDATE geometry_sharing_migration SET guard=CASE WHEN phase='copying' AND copied_through=high_water THEN 1 ELSE 0 END WHERE id=1;
DROP TRIGGER geometry_sharing_mirror_insert;
DROP TRIGGER geometry_sharing_mirror_update;
DROP TRIGGER geometry_sharing_mirror_delete;
DROP VIEW hydro_polygon_geometries_shared;
ALTER TABLE hydro_polygon_geometries RENAME TO hydro_polygon_geometries_legacy;
CREATE VIEW hydro_polygon_geometries AS SELECT o.id,o.source_type,o.source_version,o.polygon_id,o.name,o.centroid_lon,o.centroid_lat,o.bbox_min_lon,o.bbox_min_lat,o.bbox_max_lon,o.bbox_max_lat,p.geometry_geojson,p.raw_coordinates,o.updated_at FROM hydro_polygon_observations o JOIN hydro_geometry_payloads p ON p.geometry_id=o.geometry_id;
CREATE TRIGGER hydro_polygon_geometries_insert INSTEAD OF INSERT ON hydro_polygon_geometries BEGIN
INSERT INTO hydro_geometry_payloads(geometry_geojson,raw_coordinates)
 SELECT NEW.geometry_geojson,NEW.raw_coordinates WHERE NOT EXISTS (
 SELECT 1 FROM hydro_geometry_payloads WHERE geometry_geojson=NEW.geometry_geojson COLLATE BINARY AND raw_coordinates=NEW.raw_coordinates COLLATE BINARY);
 INSERT INTO hydro_polygon_observations VALUES(
 NEW.id,NEW.source_type,NEW.source_version,NEW.polygon_id,NEW.name,NEW.centroid_lon,NEW.centroid_lat,NEW.bbox_min_lon,NEW.bbox_min_lat,NEW.bbox_max_lon,NEW.bbox_max_lat,
 (SELECT geometry_id FROM hydro_geometry_payloads WHERE geometry_geojson=NEW.geometry_geojson COLLATE BINARY AND raw_coordinates=NEW.raw_coordinates COLLATE BINARY),NEW.updated_at);
END;
CREATE TRIGGER hydro_polygon_geometries_update INSTEAD OF UPDATE ON hydro_polygon_geometries BEGIN
DELETE FROM hydro_polygon_observations WHERE id=OLD.id;
INSERT INTO hydro_geometry_payloads(geometry_geojson,raw_coordinates)
 SELECT NEW.geometry_geojson,NEW.raw_coordinates WHERE NOT EXISTS (
 SELECT 1 FROM hydro_geometry_payloads WHERE geometry_geojson=NEW.geometry_geojson COLLATE BINARY AND raw_coordinates=NEW.raw_coordinates COLLATE BINARY);
 INSERT INTO hydro_polygon_observations VALUES(
 NEW.id,NEW.source_type,NEW.source_version,NEW.polygon_id,NEW.name,NEW.centroid_lon,NEW.centroid_lat,NEW.bbox_min_lon,NEW.bbox_min_lat,NEW.bbox_max_lon,NEW.bbox_max_lat,
 (SELECT geometry_id FROM hydro_geometry_payloads WHERE geometry_geojson=NEW.geometry_geojson COLLATE BINARY AND raw_coordinates=NEW.raw_coordinates COLLATE BINARY),NEW.updated_at);
END;
CREATE TRIGGER hydro_polygon_geometries_delete INSTEAD OF DELETE ON hydro_polygon_geometries BEGIN
DELETE FROM hydro_polygon_observations WHERE id=OLD.id;

END;
UPDATE geometry_sharing_migration SET phase='shared' WHERE id=1;
