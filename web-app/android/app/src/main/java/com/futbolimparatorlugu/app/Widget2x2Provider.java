package com.futbolimparatorlugu.app;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.os.Bundle;

public class Widget2x2Provider extends AppWidgetProvider {
    @Override public void onUpdate(Context c, AppWidgetManager m, int[] ids) { for (int id : ids) WidgetRenderer.render(c, m, id, WidgetRenderer.K2, R.layout.widget_2x2); }
    @Override public void onAppWidgetOptionsChanged(Context c, AppWidgetManager m, int id, Bundle o) { WidgetRenderer.render(c, m, id, WidgetRenderer.K2, R.layout.widget_2x2); }
}
