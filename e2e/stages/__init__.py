"""The browser test's stages, in the order a full run takes them (e2e/smoke.py): each needs the stages its NEEDS
names to have run first, in the same browser.
"""
ORDER = [
    'models',
    'publish',
    'forum',
    'printables_edit',
    'sync',
    'games',
    'orders',
    'library',
    'model_template',
    'sell_templates',
    'sell',
    'teach',
    'fill',
    'games_after',
    'settings',
    'features',
    'buy',
    'inserts',
    'forum_editor',
    'import_models',
    'log_and_games',
    'app_language',
    'updates',
    'profiles',
]
