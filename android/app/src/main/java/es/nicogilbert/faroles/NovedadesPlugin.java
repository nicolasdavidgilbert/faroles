package es.nicogilbert.faroles;

import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.firebase.messaging.FirebaseMessaging;

/** Apunta el móvil al canal «novedades», al que escribe tools/avisar.ts. Al desactivar la push se borra el código y con él la suscripción. */
@CapacitorPlugin(name = "Novedades")
public class NovedadesPlugin extends Plugin {

    @PluginMethod
    public void subscribe(PluginCall call) {
        try {
            FirebaseMessaging.getInstance().subscribeToTopic("novedades").addOnCompleteListener(task -> {
                if (task.isSuccessful()) call.resolve();
                else call.reject("No se pudo suscribir");
            });
        } catch (IllegalStateException e) { // sin google-services.json no hay Firebase
            call.reject("Sin Firebase");
        }
    }
}
