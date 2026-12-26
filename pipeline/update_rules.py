"""Puts the rules in data/regions into the database and exports the app's files. For when a law changed but no store did.

usage: python3 -m pipeline.update_rules
"""
import dataclasses, json
from pipeline.build import RULES
from pipeline.database import Database
from pipeline.export import OUT, export


def with_current_rules(country):
    with open(f"{RULES}/{country.rules['code']}.json") as file: return dataclasses.replace(country, rules=json.load(file))


if __name__ == "__main__":
    database = Database()
    database.save([with_current_rules(country) for country in database.load()])
    export(database.load(), OUT)
