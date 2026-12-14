const rad = d => d * Math.PI / 180;
const haversine = (a, b, c, d) => {
  const h = Math.sin(rad(c - a) / 2) ** 2 + Math.cos(rad(a)) * Math.cos(rad(c)) * Math.sin(rad(d - b) / 2) ** 2;
  return 12742000 * Math.asin(Math.sqrt(h));
};
const words = t => new Set(t.toLowerCase().match(/[\p{L}\p{M}\p{N}]{3,}/gu) || []);
const similarity = (a, b) => {
  const x = words(a), y = words(b), common = [...x].filter(w => y.has(w)).length;
  return common / (x.size + y.size - common || 1);
};
exports.saveMatches = async (conn, c) => {
  const radius = Number(process.env.DUPLICATE_RADIUS_METERS || 200);
  const [rows] = await conn.execute("SELECT id,description,latitude,longitude FROM complaints WHERE category=? AND id<>? AND status IN ('Pending','In Progress')", [c.category, c.id]);
  let found = 0;
  for (const r of rows) {
    const distance = haversine(c.latitude, c.longitude, r.latitude, r.longitude);
    const score = similarity(c.description, r.description);
    if (distance > radius || score < 0.2) continue;
    await conn.execute('INSERT INTO duplicate_complaints (complaint_id,matched_complaint_id,distance,similarity_score) VALUES (?,?,?,?)', [c.id, r.id, distance, score]);
    found++;
  }
  return found;
};
