const { retrouver, avecSource } = require('../services/passage');

const COURS = `Le traitement du paludisme simple repose sur les combinaisons à base d'artémisinine.
La confirmation par test de diagnostic rapide ou goutte épaisse est obli-
gatoire avant tout traitement. La primaquine est contre-indiquée en cas de déficit en G6PD.`;

describe('passages cités', () => {
  it('retrouve un passage recopié, malgré casse, accents et ponctuation', () => {
    expect(retrouver('la PRIMAQUINE est contre indiquee, en cas de deficit en G6PD', COURS))
      .toBe('La primaquine est contre-indiquée en cas de déficit en G6PD');
  });
  it('rend le texte du document quand un mot est coupé en fin de ligne', () => {
    expect(retrouver('test de diagnostic rapide ou goutte épaisse est obligatoire avant tout traitement', COURS))
      .toBe('test de diagnostic rapide ou goutte épaisse est obligatoire avant tout traitement');
  });
  it('tolère un mot oublié au milieu et rend le vrai texte', () => {
    expect(retrouver('Le traitement du paludisme simple repose sur combinaisons à base d\'artémisinine', COURS))
      .toBe('Le traitement du paludisme simple repose sur les combinaisons à base d\'artémisinine');
  });
  it('refuse une citation inventée, trop courte ou absente', () => {
    expect(retrouver("Selon l'OMS 2023, la dose est de 4 mg par kilo", COURS)).toBeNull();
    expect(retrouver('en cas de', COURS)).toBeNull();
    expect(retrouver(undefined, COURS)).toBeNull();
  });
  it('écarte les éléments sans source et nomme le fichier', () => {
    const out = avecSource([
      { question: 'ok', passage: 'repose sur les combinaisons à base' },
      { question: 'inventée', passage: 'une phrase que le cours ne contient pas' },
    ], COURS, 'palu.pdf');
    expect(out).toEqual([{ question: 'ok', passage: 'repose sur les combinaisons à base', sourceName: 'palu.pdf' }]);
    expect(avecSource(undefined, COURS, 'x')).toEqual([]);
  });
});
