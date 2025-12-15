require("dotenv").config();    // <<--- NECESARIO PARA QUE LEA TU .env

const express = require("express");
const app = express();
exports.app = app;

app.use(express.json());       // <<--- Para que POST y DELETE lean req.body

// Importar modelos

const { Author, Post, User } = require("./models");


// Importar dependencias de autenticación
const passport      = require('passport');
const LocalStrategy = require('passport-local').Strategy;
const { Strategy: JwtStrategy, ExtractJwt } = require('passport-jwt');
const jwt           = require('jsonwebtoken');
const bcrypt        = require('bcryptjs');


const posts = require("./posts");

const PORT = process.env.PORT || 3000;

// ───── 2. Estrategia Local (login) ─────
passport.use(
  'local',
  new LocalStrategy(
    { usernameField: 'email', passwordField: 'password', session: false },
    async (email, password, done) => {
      try {
        const user = await User.findOne({ where: { email } });

        if (!user) {
          return done(null, false, { message: 'Usuario no existe' });
        }

        const ok = await bcrypt.compare(password, user.password);
        if (!ok) {
          return done(null, false, { message: 'Contraseña incorrecta' });
        }

        return done(null, user); // ✅ autenticado
      } catch (err) {
        return done(err);
      }
    }
  )
);


/* ───── 3. Estrategia JWT (protección) ───── */
passport.use('jwt',
  new JwtStrategy(
    {
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      secretOrKey: process.env.JWT_SECRET,
      session: false
    },
    async (payload, done) => {
      try {
        const user = await User.findByPk(payload.id);
        if (!user)   return done(null, false);
        return done(null, user);
      } catch (err) { return done(err, false); }
    }
  )
);


/** Registro */
app.post('/api/signup', async (req, res) => {
  try {
    const { name, email, password } = req.body;
    const hash = await bcrypt.hash(password, 10);
    const user = await User.create({ name, email, password: hash });
    res.status(201).json({ id: user.id, email: user.email });
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

/** Login → genera token */
app.post('/api/login',
  passport.authenticate('local', { session: false }),
  (req, res) => { 
    const payload = { id: req.user.id };
    const token = jwt.sign(payload, process.env.JWT_SECRET, { expiresIn: '1h' });
    res.json({ token, token_type: 'Bearer' });
  }
);



// Ruta base
app.get("/", (req, res) => {
  res.json({ message: "Bienvenido a la API de Hybridge Blog Posts" });
});

// GET - Obtener todos los posts
app.get("/api/posts", (req, res) => {
  res.json(posts);
});

// DELETE - Eliminar un post
app.delete("/api/posts", passport.authenticate('jwt', { session: false }),(req, res) => {
  const { id } = req.body;

  if (!id) {
    return res.status(400).json({ error: "Debes enviar un id" });
  }

  const index = posts.findIndex((post) => post.id === id);

  if (index === -1) {
    return res.status(404).json({ error: "Publicación no encontrada" });
  }

  posts.splice(index, 1);

  return res.status(204).send();
});

// Iniciar el servidor (solo UNA vez)
app.listen(PORT, () => {
  console.log(`Servidor corriendo en http://localhost:${PORT}`);
});


//Ruta para crear un post
app.post("/posts", passport.authenticate('jwt', { session: false }), async (req, res) => {

  try {
    const { title, content, authorId } = req.body;

    if (!title || !content || !authorId) {
      return res.status(400).json({ error: "Título, contenido y authorId son requeridos" });
    }

    const post = await Post.create({ title, content, authorId });

    return res.status(201).json(post);
  } catch (error) {
    console.log("Error al crear post:", error);
    return res.status(500).json({ error: "Error interno del servidor" });
  }
});

// para obtener todas las publicacuines 

app.get("/posts", async (req, res) => {
  try {
    const posts = await Post.findAll({
      include: {
        model: Author,
        attributes: ["id", "name"]
      }
    });

    return res.json(posts);
  } catch (error) {
    console.log("Error al obtener posts:", error);
    return res.status(500).json({ error: "Error interno del servidor" });
  }
});
 //Ruta para obtener una publicaci'on por ID
app.get("/posts/:id", async (req, res) => {
  try {
    const post = await Post.findByPk(req.params.id, {
      include: {
        model: Author,
        attributes: ["id", "name"]
      }
    });

    if (!post) {
      return res.status(404).json({ error: "Publicación no encontrada" });
    }

    return res.json(post);
  } catch (error) {
    console.log("Error al obtener el post:", error);
    return res.status(500).json({ error: "Error interno del servidor" });
  }
});

// ruta para actualizar publicaci'on

app.put("/posts/:id", passport.authenticate('jwt', { session: false }), async (req, res) => {
  try {
    const { title, content, authorId } = req.body;

    const post = await Post.findByPk(req.params.id);

    if (!post) {
      return res.status(404).json({ error: "Publicación no encontrada" });
    }

    await post.update({
      title: title || post.title,
      content: content || post.content,
      authorId: authorId || post.authorId
    });

    return res.json(post);
  } catch (error) {
    console.log("Error al actualizar post:", error);
    return res.status(500).json({ error: "Error interno del servidor" });
  }
});

// Eliminar publicaci'on

app.delete("/posts/:id",passport.authenticate('jwt', { session: false }), async (req, res) => {
  try {
    const { id } = req.params;
    const post = await Post.findByPk(req.params.id);

    if (!post) {
      return res.status(404).json({ error: "Postno encontrado" });
    }

    await post.destroy();

    return res.status(204).send();
  } catch (error) {
    console.log("Error al eliminar post:", error);
    return res.status(500).json({ error: "Error interno del servidor" });
  }
});




// Ruta para crear autor protegida por JWT
app.post('/authors', passport.authenticate('jwt', { session: false }), async(req, res) => {
  try {
    const { name } = req.body;
    if (!name || typeof name !== 'string'|| name.length < 3) {
      return res.status(400).json({ error: 'El nombre es requerido'});
    }

    const author = await Author.create ({name});
    res.status(201).json(author);
  } catch (error){
    console.log ("Error al crear el autor:",error)
    res.status(500).json({ error: "Error interno del servidor"});
  }

});

// read: obtener todos los autores

app.get('/get-authors', async (req, res) => {
  try {
    const authors = await Author.findAll();
    res.json(authors);
  } catch (error) {
    console.log("Error al obtener los autores:", error)
    res.status(500).json ({error: 'Error interno del servidor'});
  }
})

/** Ruta protegida */
app.get('/api/profile',
  passport.authenticate('jwt', { session: false }),
  (req, res) => {
    // `req.user` viene de la estrategia JWT
    res.json({ id: req.user.id, email: req.user.email, msg: 'Acceso concedido 👋' });
  }
);
// Eliminar autor (PROTEGIDA)
app.delete(
  '/authors/:id',
  passport.authenticate('jwt', { session: false }),
  async (req, res) => {
    try {
      const author = await Author.findByPk(req.params.id);

      if (!author) {
        return res.status(404).json({ error: 'Autor no encontrado' });
      }

      await author.destroy();
      res.status(204).send();
    } catch (error) {
      res.status(500).json({ error: 'Error interno del servidor' });
    }
  }
);

/** Ruta protegida de prueba */
app.get(
  '/api/profile',
  passport.authenticate('jwt', { session: false }),
  (req, res) => {
    res.json({
      id: req.user.id,
      email: req.user.email,
      msg: 'Acceso concedido'
    });
  }
);