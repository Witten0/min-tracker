const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const path = require('path');
require('dotenv').config();
const Groq = require('groq-sdk');

const app = express();
app.use(express.json());
app.use(cors());

const groq = new Groq({ apiKey: process.env.GROQ_API_KEY });

// Din MongoDB forbindelse
const mongoURI = "mongodb+srv://witten08:Flintevej50@min-tracker.yxcs5o2.mongodb.net/trackerDB?appName=min-tracker";

mongoose.connect(mongoURI)
    .then(() => console.log("Forbundet til MongoDB Atlas!"))
    .catch(err => console.log("Fejl ved MongoDB:", err));

// Schema opdateret med 'dailyWorkout' (Gemmer dagens AI program)
const TrackerSchema = new mongoose.Schema({
    date: String,
    run: Boolean, work: Boolean, sleep: Boolean, energy: Boolean, workoutDone: Boolean,
    workDays: Number, cookFood: Number, partyNight: Number,
    dailyWorkout: { type: String, default: "" }
});

const Tracker = mongoose.model('Tracker', TrackerSchema);

app.get('/api/data', async (req, res) => {
    try {
        let data = await Tracker.findOne({});
        if (!data) {
            data = await Tracker.create({
                date: new Date().toLocaleDateString('da-DK'),
                run: false, work: false, sleep: false, energy: false, workoutDone: false,
                workDays: 0, cookFood: 0, partyNight: 0, dailyWorkout: ""
            });
        }
        res.json(data);
    } catch (err) { res.status(500).json({ error: "Fejl ved hentning" }); }
});

app.post('/api/data', async (req, res) => {
    try {
        let data = await Tracker.findOne({});
        if (data) {
            Object.assign(data, req.body);
            await data.save();
        } else {
            await Tracker.create(req.body);
        }
        res.json({ message: "Data gemt!" });
    } catch (err) { res.status(500).json({ error: "Fejl ved gemning" }); }
});

// DEN NYE RUTE: AI Personlig Træner
app.post('/api/generate-workout', async (req, res) => {
    try {
        let tracker = await Tracker.findOne({});
        
        const prompt = `Du er min hardcore personlige træner. Lav et unikt kropsvægtstræningsprogram til mig i dag som supplement til mit 2km løb.
        Min status lige nu:
        God søvn: ${tracker.sleep ? 'Ja' : 'Nej'}
        Drukket energidrik: ${tracker.energy ? 'Ja' : 'Nej'}
        
        Instruks:
        - Hvis jeg har sovet dårligt, så giv mig et lettere program (f.eks. udstrækning og let core).
        - Hvis jeg har sovet godt, så pres mig med et hårdt program (squats, armbøjninger, planke osv.).
        - Gør det varieret med 3-4 øvelser.
        
        VIGTIGT: Svar KUN med en HTML-liste i dette format:
        <ul>
            <li><span>[Sæt] x [Reps]</span> [Øvelsesnavn]</li>
        </ul>
        Skriv INGEN introduktion, INGEN afslutning, kun HTML-koden.`;

        const chatCompletion = await groq.chat.completions.create({
            messages: [{ role: 'user', content: prompt }],
            model: 'llama-3.3-70b-versatile',
            temperature: 0.8,
        });

        // Gemmer programmet i databasen
        const workoutHTML = chatCompletion.choices[0].message.content.trim();
        tracker.dailyWorkout = workoutHTML;
        tracker.workoutDone = false; // Nulstiller checkboksen når der laves nyt program
        await tracker.save();

        res.json({ dailyWorkout: workoutHTML });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: "Groq AI fejl ved træning" });
    }
});

// AI Livsstilscoach
app.post('/api/ai-coach', async (req, res) => {
    const data = req.body;
    const prompt = `Du er en støttende AI-coach. Giv mig én kort sætning på dansk (maks 25 ord) baseret på dagens data:
    Løb: ${data.run}, Træning klaret: ${data.workoutDone}, Arbejde: ${data.work}, Søvn: ${data.sleep}, Energidrik: ${data.energy}.`;

    try {
        const chatCompletion = await groq.chat.completions.create({
            messages: [{ role: 'user', content: prompt }],
            model: 'llama-3.3-70b-versatile',
            temperature: 0.7,
        });
        res.json({ message: chatCompletion.choices[0].message.content });
    } catch (error) {
        res.status(500).json({ error: "Groq AI fejl" });
    }
});

app.get('/', (req, res) => { res.sendFile(path.join(__dirname, 'index.html')); });

app.listen(3000, () => console.log('Server kører på http://localhost:3000'));