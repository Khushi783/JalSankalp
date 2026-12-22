
const rad = d => d * Math.PI / 180;

const haversine = (lat1, lon1, lat2, lon2) => {
  const h =
    Math.sin(rad(lat2 - lat1) / 2) ** 2 +
    Math.cos(rad(lat1)) *
    Math.cos(rad(lat2)) *
    Math.sin(rad(lon2 - lon1) / 2) ** 2;

  return 12742000 * Math.asin(Math.sqrt(h));
};

const words = text =>
  new Set(
    String(text || '')
      .toLowerCase()
      .match(/[\p{L}\p{M}\p{N}]{3,}/gu) || []
  );

const similarity = (a, b) => {
  const x = words(a);
  const y = words(b);

  const common = [...x].filter(word => y.has(word)).length;

  return common / (x.size + y.size - common || 1);
};

exports.findMatch = async (conn, complaint) => {
  const radius = Number(
    process.env.DUPLICATE_RADIUS_METERS || 50
  );

  const [rows] = await conn.execute(
    `SELECT id, description, latitude, longitude
     FROM complaints
     WHERE category = ?
       AND status IN ('Pending', 'Assigned', 'In Progress')
     ORDER BY id ASC
     FOR UPDATE`,
    [complaint.category]
  );

  let bestMatch = null;
  let bestScore = 0;

  for (const row of rows) {
    const distance = haversine(
      Number(complaint.latitude),
      Number(complaint.longitude),
      Number(row.latitude),
      Number(row.longitude)
    );

    const score = similarity(
      complaint.description,
      row.description
    );

    if (distance <= radius && score >= 0.2 && score > bestScore) {
      bestMatch = {
        id: row.id,
        distance,
        similarity: score
      };

      bestScore = score;
    }
  }

  return bestMatch;
};

exports.saveMatch = async (conn, complaintId, match) => {
  await conn.execute(
    `INSERT INTO duplicate_complaints
      (complaint_id, matched_complaint_id, distance, similarity_score)
     VALUES (?, ?, ?, ?)`,
    [
      complaintId,
      match.id,
      match.distance,
      match.similarity
    ]
  );
};
