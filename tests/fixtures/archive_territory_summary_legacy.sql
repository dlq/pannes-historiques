SELECT b.territory_id,
             b.territory_name,
             b.designation,
             SUM(COALESCE(b.event_count, 1)) AS event_count,
             MAX(COALESCE(b.max_customers, 0)) AS max_customers,
             MAX(COALESCE(b.latest_start_time, b.last_seen_at, b.updated_at, '')) AS latest_start_time,
             t.centroid_lon AS territory_centroid_lon,
             t.centroid_lat AS territory_centroid_lat,
             t.bbox_min_lon AS territory_bbox_min_lon,
             t.bbox_min_lat AS territory_bbox_min_lat,
             t.bbox_max_lon AS territory_bbox_max_lon,
             t.bbox_max_lat AS territory_bbox_max_lat,
             t.display_geometry_geojson AS territory_display_geometry_geojson
      FROM previous_outage_territory_bins b
      LEFT JOIN admin_territories t ON t.territory_id = b.territory_id
      WHERE b.assignment_type = 'primary'
        AND COALESCE(b.latest_start_time, b.last_seen_at, b.updated_at, '') >= ?
      GROUP BY b.territory_id
      -- Rank by retained outages, which is what the Archive list says it
      -- shows. Ordering by latest_start_time instead selected the 50 most
      -- recently active territories, so every row reported today's date by
      -- construction and the "latest observed" column carried no information.
      ORDER BY event_count DESC, max_customers DESC
      LIMIT 50
