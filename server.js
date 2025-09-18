const express = require('express');
const axios = require('axios');
const path = require('path');
const cors = require('cors');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());

// Servir archivos estáticos
app.use(express.static(path.join(__dirname, 'public')));

// Cache simple en memoria
let pokemonIndex = [];
let lastFetch = 0;
const CACHE_TTL = 1000 * 60 * 60 * 6; // 6 horas

async function fetchAllPokemon() {
  const now = Date.now();
  if (pokemonIndex.length > 0 && (now - lastFetch) < CACHE_TTL) return pokemonIndex;

  try {
    // obtener lista completa; usamos limit grande para incluir todas las generaciones
    const res = await axios.get('https://pokeapi.co/api/v2/pokemon?limit=10000');
    pokemonIndex = res.data.results.map((p, i) => ({ id: i + 1, name: p.name, url: p.url }));
    lastFetch = Date.now();
    return pokemonIndex;
  } catch (err) {
    console.error('Error fetching pokemons (10000):', err.message);
    // reintentar con limit menor
    try {
      const res2 = await axios.get('https://pokeapi.co/api/v2/pokemon?limit=1000');
      pokemonIndex = res2.data.results.map((p, i) => ({ id: i + 1, name: p.name, url: p.url }));
      lastFetch = Date.now();
      return pokemonIndex;
    } catch (err2) {
      console.error('Second attempt fetching pokemons (1000) failed:', err2.message);
      return pokemonIndex;
    }
  }
}

// Endpoint: lista + filtro por nombre
app.get('/api/pokemon', async (req, res) => {
  const q = (req.query.search || '').toLowerCase().trim();
  const type = (req.query.type || '').toLowerCase().trim();
  const limit = parseInt(req.query.limit || '60', 10);
  const offset = parseInt(req.query.offset || '0', 10);
  if (type) {
    // fetch by type from pokeapi
    try {
      const r = await axios.get(`https://pokeapi.co/api/v2/type/${encodeURIComponent(type)}`);
      const pokemons = r.data.pokemon.map(p => p.pokemon);
      const mapped = pokemons.map(p => {
        const idMatch = p.url.match(/\/(\d+)\/?$/);
        const id = idMatch ? parseInt(idMatch[1], 10) : null;
        return {
          id,
          name: p.name,
          artwork: id ? `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/${id}.png` : null,
          sprite: id ? `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/${id}.png` : null,
          shiny: id ? `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/shiny/${id}.png` : null,
          animated: id ? `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/versions/generation-v/black-white/animated/${id}.gif` : null,
        };
      });
      return res.json(mapped);
    } catch (err) {
      return res.status(400).json({ error: 'Tipo no encontrado' });
    }
  }

  const all = await fetchAllPokemon();
  let filtered = all;
  if (q) filtered = all.filter(p => p.name.includes(q));

  // map to include image URL (official artwork)
  const mapped = filtered.map(p => {
    // extract id from url if possible
    const idMatch = p.url.match(/\/(\d+)\/?$/);
    const id = idMatch ? parseInt(idMatch[1], 10) : p.id;
    return {
      id,
      name: p.name,
      // varias fuentes de imagen para frontend (artwork, sprite, shiny, animated)
      artwork: `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/${id}.png`,
      sprite: `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/${id}.png`,
      shiny: `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/shiny/${id}.png`,
      // animated GIFs (no están presentes para todos los ids, pero el frontend puede usarlos si existen)
      animated: `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/versions/generation-v/black-white/animated/${id}.gif`,
    };
  });

  // apply offset/limit
  const slice = mapped.slice(offset, offset + limit);
  res.json(slice);
});

// Endpoint: lista de tipos
app.get('/api/types', async (req, res) => {
  try {
    const r = await axios.get('https://pokeapi.co/api/v2/type');
    const types = r.data.results.map(t => t.name);
    res.json(types);
  } catch (err) {
    res.status(500).json({ error: 'No se pudieron obtener los tipos' });
  }
});

// Endpoint: detalles por nombre
app.get('/api/pokemon/:name', async (req, res) => {
  const name = req.params.name.toLowerCase();
  try {
    const r = await axios.get(`https://pokeapi.co/api/v2/pokemon/${encodeURIComponent(name)}`);
    const p = r.data;
    const payload = {
      id: p.id,
      name: p.name,
      sprites: p.sprites,
      types: p.types.map(t => t.type.name),
      height: p.height,
      weight: p.weight,
      abilities: p.abilities.map(a => a.ability.name),
      stats: p.stats.map(s => ({ name: s.stat.name, value: s.base_stat }))
    };
    res.json(payload);
  } catch (err) {
    res.status(404).json({ error: 'Pokemon no encontrado' });
  }
});

app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.listen(PORT, () => console.log(`Server running on http://localhost:${PORT}`));
