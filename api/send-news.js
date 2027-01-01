const admin = require("firebase-admin");

if (!admin.apps.length) {
  const serviceAccount = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT);
  admin.initializeApp({
    credential: admin.credential.cert(serviceAccount)
  });
}

module.exports = async (req, res) => {
  // 1. النطاق الجذري فقط (بدون مسار المجلدات) لكي يقبله المتصفح
  res.setHeader("Access-Control-Allow-Origin", "https://leb-tube.github.io");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");

  if (req.method === "OPTIONS") return res.status(200).end();
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });

  const { secret, title, summary, newsId } = req.body;

  if (secret !== "BELA_HASANA_SECRET_404") {
    return res.status(401).json({ error: "غير مصرح" });
  }

  try {
    const db = admin.firestore();
    const snapshot = await db.collection("subscribers").get();
    const tokens = [];

    snapshot.forEach((doc) => {
      if (doc.data().token) tokens.push(doc.data().token);
    });

    if (tokens.length === 0) {
      return res.status(200).json({ message: "لا يوجد مشتركون حالياً" });
    }

    const message = {
      notification: {
        title: `عاجل 404: ${title}`,
        body: summary || "اضغط لقراءة التفاصيل"
      },
      data: {
        // 2. الرابط الكامل لصفحتك مع امتداد .html وعلامة ?id=
        url: `https://github.io{newsId}`
      },
      tokens: tokens
    };

    const response = await admin.messaging().sendEachForMulticast(message);
    return res.status(200).json({ success: true, sent: response.successCount });
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
};
