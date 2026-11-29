# Géométrie locale de la Tunisie

`tunisia.json` contient uniquement les frontières publiques de la Tunisie, ses îles et la provenance du fichier. Aucune donnée MASAR n'intervient dans sa création.

Source : [Natural Earth, Admin 0 Countries, échelle 1:50m](https://github.com/nvkelso/natural-earth-vector/blob/master/geojson/ne_50m_admin_0_countries.geojson). Les [conditions de Natural Earth](https://www.naturalearthdata.com/about/terms-of-use/) placent ces données dans le domaine public et autorisent leur adaptation et redistribution. Le fichier JSON conserve les URL et le SHA-256 de la source téléchargée.

La commande `.venv\Scripts\python.exe -X utf8 scripts/prepare-tunisia-geometry.py` reproduit l’extraction. Elle conserve les attributs géographiques nécessaires, arrondit les coordonnées à cinq décimales et produit trois polygones pour un total de 186 sommets.

Cette ressource locale conserve les frontières utilisées par la première version du suivi. Le parcours actuel dessine sa route symbolique à partir de courbes et de cinq repères fixes définis dans `mapGeometry.ts`. La géométrie reste indépendante du sens RTL/LTR de l’interface.
