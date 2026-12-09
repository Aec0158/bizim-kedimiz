package com.bizimkedimiz.auth;

import android.app.Activity;
import android.os.CancellationSignal;

import androidx.credentials.Credential;
import androidx.credentials.CredentialManager;
import androidx.credentials.CredentialManagerCallback;
import androidx.credentials.CustomCredential;
import androidx.credentials.GetCredentialRequest;
import androidx.credentials.GetCredentialResponse;
import androidx.credentials.exceptions.GetCredentialCancellationException;
import androidx.credentials.exceptions.GetCredentialException;
import androidx.credentials.exceptions.NoCredentialException;

import com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption;
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential;

import java.util.concurrent.Executors;

/** Unity'den çağrılır: Android'in Google hesap seçicisini açar ve Google kimlik jetonunu döndürür. */
public final class GoogleSignInBridge {
    public interface Callback {
        void onToken(String idToken);
        void onError(String code, String message);
    }

    private GoogleSignInBridge() {}

    public static void signIn(final Activity activity, final String webClientId, final Callback callback) {
        activity.runOnUiThread(() -> {
            try {
                CredentialManager manager = CredentialManager.create(activity);
                GetSignInWithGoogleOption option = new GetSignInWithGoogleOption.Builder(webClientId).build();
                GetCredentialRequest request = new GetCredentialRequest.Builder().addCredentialOption(option).build();
                manager.getCredentialAsync(activity, request, new CancellationSignal(), Executors.newSingleThreadExecutor(),
                    new CredentialManagerCallback<GetCredentialResponse, GetCredentialException>() {
                        @Override
                        public void onResult(GetCredentialResponse response) {
                            Credential credential = response.getCredential();
                            if (credential instanceof CustomCredential
                                    && GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL.equals(credential.getType())) {
                                try {
                                    callback.onToken(GoogleIdTokenCredential.createFrom(credential.getData()).getIdToken());
                                } catch (Exception error) {
                                    callback.onError("parse", String.valueOf(error.getMessage()));
                                }
                            } else {
                                callback.onError("type", credential.getType());
                            }
                        }

                        @Override
                        public void onError(GetCredentialException error) {
                            String code = error instanceof GetCredentialCancellationException ? "cancelled"
                                : error instanceof NoCredentialException ? "no_account" : "failed";
                            callback.onError(code, error.getClass().getSimpleName() + ": " + error.getMessage());
                        }
                    });
            } catch (Exception error) {
                callback.onError("failed", error.getClass().getSimpleName() + ": " + error.getMessage());
            }
        });
    }
}
