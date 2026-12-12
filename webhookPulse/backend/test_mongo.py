import os
import certifi
from dotenv import load_dotenv
from pymongo import MongoClient

load_dotenv()
mongo_uri = os.getenv("MONGO_URI")

client = MongoClient(
    mongo_uri,
    serverSelectionTimeoutMS=10000,
    tlsCAFile=certifi.where()
)

print(client.admin.command("ping"))
