"""Valida una ortofoto XYZ; --publicar la transfiere y registra sin sobrescribir.

Reutiliza el publicador con SHA-256, bloqueo, respaldo y registro atómico.
La ortofoto se activa desde Capas → Ortomosaicos; inicialmente está apagada.
"""
from cargar_ambiente import main

if __name__ == '__main__':
    main(tema='ortofoto')
