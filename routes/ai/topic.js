const express = require('express');
const router  = express.Router();

// Ancien « sujet libre » : l'IA rédigeait quiz et cartes sans document ni source.
// Tout contenu doit désormais venir d'un document fourni ou de la banque relue
// (/api/sante). La route répond encore pour les versions de l'app restées en cache.
router.post('/topic', (req, res) => {
  res.status(410).json({ error: "Les sujets libres créés par l'IA sont retirés. Rechargez la page pour réviser vos documents ou les questions de pharmacie." });
});

module.exports = router;
