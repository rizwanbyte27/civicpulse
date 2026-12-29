"""
Our models point at tables that already exist in Supabase (managed = False).
For tests only, we let Django create those tables in a temporary SQLite database.
"""
from django.apps import apps
from django.test.runner import DiscoverRunner


class ManagedModelTestRunner(DiscoverRunner):
    def setup_test_environment(self, *args, **kwargs):
        self._unmanaged = [m for m in apps.get_app_config("issues").get_models() if not m._meta.managed]
        for model in self._unmanaged:
            model._meta.managed = True
        super().setup_test_environment(*args, **kwargs)

    def teardown_test_environment(self, *args, **kwargs):
        super().teardown_test_environment(*args, **kwargs)
        for model in self._unmanaged:
            model._meta.managed = False
