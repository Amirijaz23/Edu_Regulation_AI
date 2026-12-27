from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("core", "0005_response_diagnostics"),
    ]

    operations = [
        migrations.AddField(
            model_name="user",
            name="study_level",
            field=models.CharField(blank=True, max_length=100),
        ),
        migrations.AddField(
            model_name="user",
            name="response_tone",
            field=models.CharField(blank=True, max_length=50),
        ),
    ]
