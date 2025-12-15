// Almacenamiento en memoria para los posts

const passport = require("passport");
const { app } = require(".");

// (en una aplicación real usarías una base de datos)
let posts = [
  { id: 1, title: 'Primer post', content: 'Contenido del primer post', author: 'Admin', date: new Date() },
  { id: 2, title: 'Segundo post', content: 'Contenido del segundo post', author: 'Admin', date: new Date() }
];

module.exports = posts;
// POST - Crear un nuevo post
app.post("/api/posts", passport.authenticate('jwt', { session: false }), (req, res) => {
  const { title, content, author } = req.body;

  if (!title || !content || !author) {
    return res.status(400).json({ error: "Todos los campos son requeridos" });
  }

  const newPost = {
    id: posts.length + 1,
    title,
    content,
    author,
    date: new Date()
  };

  posts.push(newPost);
  res.status(201).json(newPost);
});

