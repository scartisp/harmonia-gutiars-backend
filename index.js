const express = require("express");
const cors = require("cors");
const multer = require("multer");
const Joi = require('joi');
const mongoose = require("mongoose");
require('dotenv').config();

const app = express();
app.use(express.static("public"));
app.use("/uploads", express.static("uploads"));
app.use(express.json());
app.use(cors());

mongoose
  .connect(process.env.MONGODB_URI)
  .then(() => console.log("Connected to mongodb..."))
  .catch((err) => console.error("could not connect ot mongodb...", err));

const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        cb(null, "./public/images/");
    },
    filename: (req, file, cb) => {
        cb(null, file.originalname);
    },
});

const upload = multer({ storage: storage });

app.get("/", (req, res) => {
    res.sendFile(__dirname + "/public/index.html");
});

//!temporary list, will expand upon later
let genres = ['rock', 'blues', 'country', 'funk', 'jazz', 'metal'];

app.get('/api/genres', (req, res) => {
    res.send(genres);
});
//!temporary list, will expand upon later
let techniques = ['strumming', 'dead note', 'open chord', 'hammer on',
    'pull off', 'sweep picking', 'bend', 'tremelo picking', 'legatto', 'syncopation',
    'staccoto', 'hybrid picking', 'palm muting', 'power chord', 'sliding', 'hybrid picking', 'finger picking',
    'thumping', 'string skipping', 'vibrato'];
app.get('/api/techniques', (req, res) => {
    res.send(techniques);
});

const songSchema = new mongoose.Schema({
    title: String,
    artist: String,
    img: String,
    rating: String,
    rating_count: Number,
    techniques: [String],
    videoId: String
});
const Song = mongoose.model('Song', songSchema)

app.get('/api/songs', async (req, res) => {
    const songs = await Song.find();
    res.send(songs);
});

app.get('/api/songs/:id', async (req, res) => {
    const song = await Song.findById(req.params.id);
    res.send(song);
});

app.post('/api/songs', upload.single('img'), async (req, res) => {
    const result = postSongSchema.validate(req.body);
    if (result.error) {
        console.log('Error in validation');
        res.status(400).send(result.error.details[0].message);
        return;
    }
    if (!req.file) {
        res.status(400).send('an image is required');
        return
    }
    const { title, artist, genre, techniques, link } = result.value;
    const song = new Song({
        title: title,
        artist: artist,
        img: 'images/' + req.file.filename,
        genre: genre,
        rating: '10',
        rating_count: 0,
        techniques: techniques,
        videoId: getVideoId(link)
    });
    const newSong = await song.save();
    res.status(200).send(newSong);
});

app.patch('/api/songs/:id', upload.single('img'), async (req, res) => {
    const result = patchSongSchema.validate(req.body);
    if (result.error) {
        return res.status(400).send(result.error.details[0].message);
    }
    if (Object.keys(result.value).length === 0 && !req.file) {
        return res.status(400).send('Nothing to update');
    }
    const fieldsToUpdate = {
        title: req.body.title,
        artist: req.body.artist,
        genre: req.body.genre,
        rating: req.body.rating,
        techniques: req.body.techniques
    }
    const link = req.body.link;
    if (link) fieldsToUpdate.videoId = getVideoId(link);
    if (req.file) fieldsToUpdate.img = 'images/' + req.file.filename;
    
    const success = await Song.updateOne({_id:req.params.id}, fieldsToUpdate)
    if (!success) {
        res.status(404).send('Song not found');
        return
    }
    const song = await Song.findById(req.params.id)
    res.send(song);
});

app.delete('/api/songs/:id', async (req, res) => {
    const song = await Song.findByIdAndDelete(req.params.id);
    if (!song) {
        return res.status(404).send('Song not found');
    }
    
    res.status(200).send(song);
})

// Pulls the 11-character video ID out of any common YouTube URL format.
// Returns null if the link isn't a YouTube video URL.
const getVideoId = link => {
    let url;
    try {
        url = new URL(link);
    } catch {
        return null;
    }

    const host = url.hostname.replace(/^(www\.|m\.|music\.)/, '');
    let id = null;

    if (host === 'youtu.be') {
        // https://youtu.be/ID?si=...
        id = url.pathname.slice(1);
    } else if (host === 'youtube.com') {
        if (url.pathname === '/watch') {
            // https://www.youtube.com/watch?v=ID&t=30s
            id = url.searchParams.get('v');
        } else {
            // https://www.youtube.com/shorts/ID, /embed/ID, /live/ID
            const match = url.pathname.match(/^\/(shorts|embed|live)\/([^/]+)/);
            if (match) id = match[2];
        }
    }

    return /^[\w-]{11}$/.test(id) ? id : null;
};

const songFields = {
    title: Joi.string().min(1),
    artist: Joi.string().min(1),
    genre: Joi.string().valid(...genres),
    techniques: Joi.array().items(Joi.string().valid(...techniques)).single().unique().max(5),
    link: Joi.string().custom((value, helpers) =>
        getVideoId(value) ? value : helpers.error('any.invalid')
    ).messages({ 'any.invalid': 'link must be a YouTube video URL' })
};

const postSongSchema = Joi.object({
    ...songFields,
    title: songFields.title.required(),
    artist: songFields.artist.required(),
    genre: songFields.genre.required(),
    link: songFields.link.required(),
    techniques: songFields.techniques.default([]),
});

const patchSongSchema = Joi.object(songFields);

app.listen(3002, () => {
    console.log("I'm listening");
});