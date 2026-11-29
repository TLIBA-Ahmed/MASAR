import argparse

from ..config import settings
from ..db import one, transaction
from . import DEMO_ACCESS_CODE


def main():
    parser = argparse.ArgumentParser(description='Afficher le code commun des comptes de démonstration.')
    parser.add_argument('employee_id')
    args = parser.parse_args()
    if settings.identity_mode != 'demo':
        parser.error('Le mode de démonstration est désactivé.')
    with transaction() as connection:
        account = one(connection, 'SELECT id FROM authz.demo_identities() WHERE id=:id', id=args.employee_id)
    if not account:
        parser.error('Compte de démonstration actif introuvable.')
    print(DEMO_ACCESS_CODE)


if __name__ == '__main__':
    main()
