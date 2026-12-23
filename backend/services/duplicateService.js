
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
    process.env.DUPLICATE_RADIUS_METERS || 200
  );

  const [rows] = await conn.execute(
    `SELECT id, user_id, description, latitude, longitude
     FROM complaints
     WHERE category = ?
       AND status IN ('Pending', 'Assigned', 'In Progress', 'Pending Verification')
     ORDER BY id ASC
     FOR UPDATE`,
    [complaint.category]
  );

  let mergeMatch = null;
  let userDuplicate = null;
  let bestMergeScore = 0;
  let bestUserScore = 0;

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

    if (score < 0.2) continue;
    if (Number(row.user_id) !== Number(complaint.user_id) && distance <= radius && score > bestMergeScore) {
      mergeMatch = { id: row.id, distance, similarity: score, type: 'merge_other_user' };
      bestMergeScore = score;
    } else if (Number(row.user_id) === Number(complaint.user_id) && distance > radius && score > bestUserScore) {
      userDuplicate = { id: row.id, distance, similarity: score, type: 'same_user_different_location' };
      bestUserScore = score;
    }
  }

  return mergeMatch || userDuplicate;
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
