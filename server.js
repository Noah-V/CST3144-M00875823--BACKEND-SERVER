var express = require("express");
var cors = require("cors");
var path = require("path");
require("dotenv").config({ path: "./config.env" });

const { MongoClient, ObjectId } = require("mongodb");
const uri = process.env.MONGODB_PREFIX + process.env.MONGODB_USERNAME + ":" + process.env.MONGODB_PASSWORD + process.env.MONGODB_URL;
const client = new MongoClient(uri);
const db = client.db("fullstack-lessons");

async function collectionExists(name) {
	const collections = await db.listCollections({ name: name }).toArray();
	console.log(collections);
	console.log(
		"Collections in the database:",
		collections.map((collection) => collection.name),
	);
	return collections.length > 0;
}

var app = express();
const PORT = process.env.PORT || 3000;

app.set("json spaces", 2);
app.use(cors());
app.use(express.json());

app.use(function (request, response, next) {
	console.log("Incoming " + request.method + " request to " + request.url);
	next();
});

var imagesPath = path.resolve(__dirname, "images");
app.use("/images", express.static(imagesPath));

app.use("/images", function (request, response) {
	response.status(404).json({ error: "Image " + request.url + " does not exist" });
});

app.get("/", function (request, response) {
	response.send("Server is live");
});

app.get("/lessons", async function (request, response) {
	try {
		if (!(await collectionExists("lessons"))) {
			return response.status(404).json({ error: "Lessons collection is not available in the database" });
		}
		let collection = db.collection("lessons");
		let results = await collection.find({}).toArray();
		response.send(results);
	} catch (err) {
		console.error(err);
		response.status(500).json({ error: "Failed to load lessons" });
	}
});

app.get("/altlessons", async function (request, response) {
	try {
		if (!(await collectionExists("lessons"))) {
			return response.status(404).json({ error: "Lessons collection is not available in the database" });
		}
		let collection = db.collection("lessons");
		let results = await collection.find({ availability: { $gte: 1 } }).toArray();
		//$gte means greater than or equal to and this is mongodb's operator that filters out lessons that have availability less than 1.
		response.send(results);
	} catch (err) {
		console.error(err);
		response.status(500).json({ error: "Failed to load available lessons" });
	}
});

app.post("/orders", async function (request, response) {
	try {
		if (!(await collectionExists("orders"))) {
			return response.status(404).json({ error: "Orders collection is not available in the database" });
		}
		var body = request.body;
		let collection = db.collection("orders");
		let result = await collection.insertOne(body);
		response.send(result);
	} catch (err) {
		console.error(err);
		response.status(500).json({ error: "Failed to save order" });
	}
});

app.post("/altorders", async function (request, response) {
	try {
		if (!(await collectionExists("orders"))) {
			return response.status(404).json({ error: "Orders collection is not available in the database" });
		}
		var body = request.body;
		let collection = db.collection("orders");
		let existingOrder = await collection.findOne({ telephone: body.telephone });
		if (existingOrder) {
			return response.status(409).json({ error: "An order with this telephone number already exists" });
		}
		let result = await collection.insertOne(body);
		response.send(result);
	} catch (err) {
		console.error(err);
		response.status(500).json({ error: "Failed to save order" });
	}
});

app.put("/lessons/:_id", async function (request, response) {
	var body = request.body;
	let collection = db.collection("lessons");
	let requestIds = request.params._id.split(",").map((id) => id.trim());
	try {
		if (!(await collectionExists("lessons"))) {
			return response.status(404).json({ error: "Lessons collection is not available in the database" });
		}

		for (let i = 0; i < requestIds.length; i++) {
			if (!ObjectId.isValid(requestIds[i])) {
				return response.status(400).json({ error: "Invalid lesson ID: " + requestIds[i] });
			}
		}

		if (Array.isArray(body)) {
			if (body.length !== requestIds.length) {
				return response.status(400).json({ error: "Number of update objects must match number of lesson IDs" });
			}
			let totalMatched = 0;
			let totalModified = 0;
			for (let i = 0; i < requestIds.length; i++) {
				const query = { _id: new ObjectId(requestIds[i]) };
				const updates = {
					$set: body[i],
				};
				let singleResult = await collection.updateOne(query, updates);
				totalMatched += singleResult.matchedCount;
				totalModified += singleResult.modifiedCount;
			}
			if (totalMatched === 0) {
				return response.status(404).json({ error: "Lesson not found" });
			}
			let result = {
				acknowledged: true,
				matchedCount: totalMatched,
				modifiedCount: totalModified,
			};
			response.send(result);
			console.log(result);
			return;
		}

		let objectIds = requestIds.map((id) => new ObjectId(id));

		const query = { _id: { $in: objectIds } };
		const updates = {
			$set: body,
		};
		let result = await collection.updateMany(query, updates);
		if (result.matchedCount === 0) {
			return response.status(404).json({ error: "Lesson not found" });
		}
		response.send(result);
		console.log(result);
	} catch (err) {
		console.error(err);
		response.status(500).json({ error: "Failed to update lesson" });
	}
});

app.get("/orders", async function (request, response) {
	try {
		if (!(await collectionExists("orders"))) {
			return response.status(404).json({ error: "Orders collection does not exist" });
		}
		const collection = db.collection("orders");
		const results = await collection.find({}).toArray();
		response.send(results);
	} catch (err) {
		console.error(err);
		response.status(500).json({ error: "Failed to load orders" });
	}
});

app.delete("/orders/:id", async function (request, response) {
	const requestId = request.params.id;
	try {
		if (!(await collectionExists("orders"))) {
			return response.status(404).json({ error: "Orders collection does not exist" });
		}
		if (!ObjectId.isValid(requestId)) {
			return response.status(400).json({ error: "Invalid order ID" });
		}
		const query = { _id: new ObjectId(requestId) };
		const collection = db.collection("orders");
		let result = await collection.deleteOne(query);
		if (result.deletedCount === 0) {
			return response.status(404).json({ error: "Order not found" });
		}
		console.log(result);
		response.status(200).send(result);
	} catch (error) {
		console.error(error);
		response.status(500).json({ error: "Failed to delete order" });
	}
});

app.get("/search", async function (request, response) {
	try {
		if (!(await collectionExists("lessons"))) {
			return response.status(404).json({ error: "Lessons collection is not available in the database" });
		}
		let collection = db.collection("lessons");
		let q = (request.query.q || "").trim();
		if (q === "") {
			let allLessons = await collection.find({}).toArray();
			return response.send(allLessons);
		}
		let safeQuery = q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
		let regex = new RegExp(safeQuery, "i");
		let results = await collection
			.find({
				$or: [
					{ subject: regex },
					{ location: regex },
					{ price: regex },
					{ $expr: { $regexMatch: { input: { $toString: "$availability" }, regex: safeQuery, options: "i" } } },
					{ $expr: { $regexMatch: { input: { $toString: "$price" }, regex: safeQuery, options: "i" } } },
				],
			})
			.toArray();
		response.send(results);
	} catch (err) {
		console.error(err);
		response.status(500).json({ error: "Failed to search lessons" });
	}
});

app.get("/teachers", async function (request, response) {
	try {
		if (!(await collectionExists("teachers"))) {
			return response.status(404).json({ error: "Teachers collection is not available in the database" });
		}
		let collection = db.collection("teachers");
		let results = await collection.find({}).toArray();
		response.send(results);
	} catch (err) {
		console.error(err);
		response.status(500).json({ error: "Failed to load teachers" });
	}
});

app.get("/teachers/:id/lessons", async function (request, response) {
	try {
		if (!(await collectionExists("teachers")) || !(await collectionExists("lessons"))) {
			return response.status(404).json({ error: "Required collections are not available in the database" });
		}
		let teachersCollection = db.collection("teachers");
		let lessonsCollection = db.collection("lessons");
		let rawId = request.params.id;
		let teacherQuery = ObjectId.isValid(rawId) ? { _id: new ObjectId(rawId) } : { id: Number(rawId) };
		let teacher = await teachersCollection.findOne(teacherQuery);
		if (!teacher) {
			return response.status(404).json({ error: "Teacher not found" });
		}
		let results = await lessonsCollection.find({ id: { $in: teacher.lessonIDs || [] } }).toArray();
		response.send(results);
	} catch (err) {
		console.error(err);
		response.status(500).json({ error: "Failed to load teacher lessons" });
	}
});

app.get("/enrolment/:lessonid", async function (request, response) {
	try {
		if (!(await collectionExists("orders"))) {
			return response.status(404).json({ error: "Orders collection is not available in the database" });
		}
		let rawId = request.params.lessonid;
		let lessonId = Number(rawId);
		if (ObjectId.isValid(rawId)) {
			let lesson = await db.collection("lessons").findOne({ _id: new ObjectId(rawId) });
			if (!lesson) {
				return response.status(404).json({ error: "Lesson not found" });
			}
			lessonId = lesson.id;
		}
		if (isNaN(lessonId)) {
			return response.status(400).json({ error: "Invalid lesson ID" });
		}
		let ordersCollection = db.collection("orders");
		let orders = await ordersCollection.find({ lessonIDs: lessonId }).toArray();
		let enrolment = 0;
		for (let i = 0; i < orders.length; i++) {
			if (Array.isArray(orders[i].lessonIDs)) {
				for (let j = 0; j < orders[i].lessonIDs.length; j++) {
					if (orders[i].lessonIDs[j] === lessonId) {
						enrolment += 1;
					}
				}
			}
		}
		response.json({ lessonId: lessonId, enrolment: enrolment });
	} catch (err) {
		console.error(err);
		response.status(500).json({ error: "Failed to calculate enrolment" });
	}
});

app.use(function (request, response) {
	response.status(404).json({ error: "Route " + request.url + " is not available" });
});

async function startServer() {
	try {
		await client.connect();
		console.log("MongoDb connection done");

		app.listen(PORT, function () {
			console.log("App is live at", PORT);
		});
	} catch (err) {
		console.error("Failed to connect to MongoDB:", err);
		process.exit(1);
	}
}

startServer();
